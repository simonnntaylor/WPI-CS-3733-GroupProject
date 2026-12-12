// POST /organization/removeDonationCenter
// Login required: only the organization can do this.
// Lets the organization remove ANY donation center (a center can also remove
// itself with POST /donationCenter/remove).
// Request:  { "center": "DC3733" }
// Response: 200 { "name": "DC3733", "message": "Donation center successfully removed" }
//           400 { "error": "Donation center name is required" }
//           400 { "error": "Donation center not found" }
//           403 { "error": "Only the organization can remove donation centers" }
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

// Talks to Cognito (the login system). Made once, outside the handler, so
// it can be reused between requests.
const cognito = new CognitoIdentityProviderClient({});

export const handler = async (event: any) => {
  // 1. Make sure the organization is logged in.
  const username = requireGroup(event, 'Organization');
  if (!username) {
    return fail('Only the organization can remove donation centers', 403);
  }

  // 2. Read the center's name from the request body.
  let center: string;
  try {
    const body = JSON.parse(event.body ?? '{}');
    center = typeof body.center === 'string' ? body.center.trim() : '';
  } catch {
    return fail('Request body must be valid JSON');
  }
  if (center === '') {
    return fail('Donation center name is required');
  }

  // 3. Delete the center from the database. RETURNING gives back the deleted
  //    row, so no rows means there was no center with that name.
  const rows = await query(
    'DELETE FROM donation_centers WHERE name = $1 RETURNING name',
    [center]
  );
  if (rows.length === 0) {
    return fail('Donation center not found');
  }

  // 4. Delete the center's login from Cognito (the username is the center's
  //    name). Some old test centers never had a login, so "user not found"
  //    is fine: the center is still removed.
  try {
    await cognito.send(
      new AdminDeleteUserCommand({
        UserPoolId: process.env.USER_POOL_ID,
        Username: center,
      })
    );
  } catch (err: any) {
    if (err?.name !== 'UserNotFoundException') {
      throw err;
    }
  }

  return ok({ name: center, message: 'Donation center successfully removed' });
};
