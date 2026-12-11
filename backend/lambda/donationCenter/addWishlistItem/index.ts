// POST /donationCenter/addWishlistItem
// Login required: only a logged-in donation center (adds to its OWN wish list).
// Request:  { "category": "CS3733Swag", "name": "X7" }
// Response: 200 { "category": "CS3733Swag", "name": "X7", "message": "Wish list item successfully added" }
//           400 { "error": "Category and item name are required" }
//           400 { "error": "Category item does not exist" }
//           400 { "error": "Item is already on the wish list" }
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

  // 3. Add it. The primary key is (center, category, item), so adding the
  //    same item twice hits ON CONFLICT and inserts nothing: RETURNING then
  //    gives back no rows.
  let inserted: any[];
  try {
    inserted = await query(
      `INSERT INTO wish_list_items (center_name, category_name, item_name)
       VALUES ($1, $2, $3)
       ON CONFLICT (center_name, category_name, item_name) DO NOTHING
       RETURNING item_name`,
      [centerName, category, name]
    );
  } catch (err: any) {
    // 23503 = foreign key violation: no category item with that name.
    if (err?.code === '23503') {
      return fail('Category item does not exist');
    }
    throw err;
  }
  if (inserted.length === 0) {
    return fail('Item is already on the wish list');
  }

  return ok({ category, name, message: 'Wish list item successfully added' });
};
