// POST /donationCenter/remove
// Login required: only a logged-in donation center can remove itself.
// Request:  { "confirm": true }
// Response: 200 { "name": "DC3733", "message": "Donation center successfully removed" }
//           400 { "error": "Removal must be confirmed" }
//           403 { "error": "Only donation centers can remove their registration" }
//           404 { "error": "Donation center not found" }
//
// Removing a center does two things:
//   1. Deletes it from the donation_centers table. Its inventory, wish list
//      and boxes are deleted too (ON DELETE CASCADE in db/schema.sql).
//   2. Deletes its login from Cognito, so it can't log in anymore.

import {
  CognitoIdentityProviderClient,
  AdminDeleteUserCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

// Talks to Cognito (the login system). It's made once, outside the handler,
// so it can be reused between requests.
const cognito = new CognitoIdentityProviderClient({});

export const handler = async (event: any) => {
  // 1. Make sure a donation center is logged in. Its username is its name.
  const username = requireGroup(event, 'DonationCenter');
  if (!username) {
    return fail('Only donation centers can remove their registration', 403);
  }

  // 2. Read the request body and make sure the removal was confirmed.
  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return fail('Invalid request body', 400);
  }

  if (body?.confirm !== true) {
    return fail('Removal must be confirmed', 400);
  }

  // 3. Delete the center from the database. RETURNING gives back the deleted
  //    row, so no rows means there was no center with that name.
  const rows = await query(
    'DELETE FROM donation_centers WHERE name = $1 RETURNING name',
    [username]
  );

  if (rows.length === 0) {
    return fail('Donation center not found', 404);
  }

  // 4. Delete the center's login from Cognito, so it can't log in again.
  //    USER_POOL_ID is set for this Lambda in lib/backend-stack.ts.
  await cognito.send(
    new AdminDeleteUserCommand({
      UserPoolId: process.env.USER_POOL_ID,
      Username: username,
    })
  );

  return ok({
    name: rows[0].name,
    message: 'Donation center successfully removed',
  });
};
