// POST /donationCenter/removeWishlistItem
// Login required: only a logged-in donation center (removes from its OWN wish list).
// Request:  { "category": "CS3733Swag", "name": "X1" }
// Response: 200 { "category": "CS3733Swag", "name": "X1", "message": "Wish list item successfully removed" }
//           400 { "error": "Category and item name are required" }
//           400 { "error": "Item is not on the wish list" }
//           403 { "error": "Only donation centers can change their wish list" }

import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Make sure a donation center is logged in. Its username is its name.
  const centerName = requireGroup(event, 'DonationCenter');
  if (!centerName) {
    return fail('Only donation centers can change their wish list', 403);
  }

  // 2. Read the category and item name from the request body.
  let category: string;
  let name: string;
  try {
    const body = JSON.parse(event.body ?? '{}');
    category = typeof body.category === 'string' ? body.category.trim() : '';
    name = typeof body.name === 'string' ? body.name.trim() : '';
  } catch {
    return fail('Request body must be valid JSON');
  }
  if (category === '' || name === '') {
    return fail('Category and item name are required');
  }

  // 3. Delete it from this center's wish list. RETURNING gives back the
  //    deleted row, so no rows means it wasn't on the wish list.
  const deleted = await query(
    `DELETE FROM wish_list_items
      WHERE center_name = $1 AND category_name = $2 AND item_name = $3
      RETURNING item_name`,
    [centerName, category, name]
  );
  if (deleted.length === 0) {
    return fail('Item is not on the wish list');
  }

  return ok({ category, name, message: 'Wish list item successfully removed' });
};
