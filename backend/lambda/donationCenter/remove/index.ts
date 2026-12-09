import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  const username = requireGroup(event, 'DonationCenter');
  if (!username) {
    return fail('Only donation centers can remove their registration', 403);
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return fail('Invalid request body', 400);
  }

  if (body?.confirm !== true) {
    return fail('Removal must be confirmed', 400);
  }

  const rows = await query(
    'DELETE FROM donation_centers WHERE name = $1 RETURNING name',
    [username]
  );

  if (rows.length === 0) {
    return fail('Donation center not found', 404);
  }

  return ok({
    name: rows[0].name,
    message: 'Donation center successfully removed',
  });
};
