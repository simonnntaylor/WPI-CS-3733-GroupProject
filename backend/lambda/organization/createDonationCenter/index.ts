// POST /organization/createDonationCenter
// Login required (any logged-in user, group is NOT checked for now).
// Request:  {
//   "username": "worcesterCenter",          // the center's login, no spaces
//   "password": "Example1!",                // must meet the Cognito password rules
//   "email":    "center@example.com",       // the user pool requires an email
//   "name":     "Worcester Donation Center",// display name
//   "address":  "100 Institute Rd, Worcester, MA 01609"
// }
// Response: 200 { "username": "worcesterCenter", "message": "Donation center successfully created" }
//           400 { "error": "..." } e.g. "Username already taken"
//
// Does two things:
//   1. Creates the center's login in Cognito and puts it in the
//      "DonationCenter" group (so it can log in right away, no email code).
//   2. Adds the center to the donation_centers table. Its `name` column is
//      the username (that's how the center dashboard finds it after login),
//      and `display_name` is the nice name.
// If step 2 fails, the Cognito user from step 1 is deleted again so we don't
// leave a login with no center behind.
//
// Latitude/longitude are left empty for now (the form has no fields for them).

import {
  CognitoIdentityProviderClient,
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
  AdminAddUserToGroupCommand,
  AdminDeleteUserCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { query } from '../../shared/db';
import { getUsername } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

const cognito = new CognitoIdentityProviderClient({});
const USER_POOL_ID = process.env.USER_POOL_ID!; // set in lib/backend-stack.ts

// Reads one text field from the body, trimmed ('' if missing).
function field(body: any, key: string): string {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

export const handler = async (event: any) => {
  // 1. Make sure someone is logged in.
  //    TEMPORARY: group check turned off. Later: requireGroup(event, 'Organization').
  const loggedIn = getUsername(event);
  if (!loggedIn) {
    return fail('Not logged in', 401);
  }

  // 2. Read and check the form fields.
  let body: any;
  try {
    body = JSON.parse(event.body ?? '{}');
  } catch {
    return fail('Request body must be valid JSON');
  }
  const username = field(body, 'username');
  const email = field(body, 'email');
  const name = field(body, 'name');
  const address = field(body, 'address');
  const password = typeof body.password === 'string' ? body.password : ''; // don't trim passwords

  if (!username || !password || !email || !name || !address) {
    return fail('All fields are required');
  }
  if (/\s/.test(username)) {
    return fail("Username can't contain spaces");
  }

  // 3. Which organization the center belongs to.
  //    TEMPORARY (group check off): the logged-in user if they're an
  //    organization, otherwise the site's single organization.
  const orgRows = await query(
    `SELECT username FROM organizations
      ORDER BY (username = $1) DESC, username
      LIMIT 1`,
    [loggedIn]
  );
  if (orgRows.length === 0) {
    return fail('No organization exists yet');
  }
  const organization = orgRows[0].username;

  // 4. Stop early if the database already has a center with this username.
  const existing = await query(
    'SELECT 1 FROM donation_centers WHERE lower(name) = lower($1)',
    [username]
  );
  if (existing.length > 0) {
    return fail('Username already taken');
  }

  // 5. Create the Cognito login.
  try {
    // SUPPRESS = don't email a temporary password; we set the real one next.
    // email_verified = true so login doesn't ask for an email code.
    await cognito.send(
      new AdminCreateUserCommand({
        UserPoolId: USER_POOL_ID,
        Username: username,
        MessageAction: 'SUPPRESS',
        UserAttributes: [
          { Name: 'email', Value: email },
          { Name: 'email_verified', Value: 'true' },
        ],
      })
    );
  } catch (err: any) {
    if (err?.name === 'UsernameExistsException') return fail('Username already taken');
    if (err?.name === 'InvalidParameterException') return fail(err.message); // e.g. bad email
    throw err;
  }

  try {
    // Permanent = true, so the center isn't forced to pick a new password
    // on first login.
    await cognito.send(
      new AdminSetUserPasswordCommand({
        UserPoolId: USER_POOL_ID,
        Username: username,
        Password: password,
        Permanent: true,
      })
    );
    await cognito.send(
      new AdminAddUserToGroupCommand({
        UserPoolId: USER_POOL_ID,
        Username: username,
        GroupName: 'DonationCenter',
      })
    );

    // 6. Add the center to the database.
    await query(
      `INSERT INTO donation_centers (name, display_name, organization_username, street_address)
       VALUES ($1, $2, $3, $4)`,
      [username, name, organization, address]
    );
  } catch (err: any) {
    // Something failed after the login was made: delete it again.
    await cognito
      .send(new AdminDeleteUserCommand({ UserPoolId: USER_POOL_ID, Username: username }))
      .catch(() => {}); // best effort

    // e.g. "Password must have uppercase characters"
    if (err?.name === 'InvalidPasswordException') return fail(err.message);
    if (err?.code === '23505') return fail('Username already taken'); // duplicate key in the DB
    throw err;
  }

  return ok({ username, message: 'Donation center successfully created' });
};
