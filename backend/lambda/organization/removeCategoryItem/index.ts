// POST /organization/removeCategoryItem
// Login required (any logged-in user, group is NOT checked for now).
// Request:  { "category": "Furniture", "name": "Chair" }
// Response: 200 { "category": "Furniture", "name": "Chair", "message": "Item successfully removed" }
//           400 { "error": "Category and item name are required" }
//           400 { "error": "Category for this item does not exist" }
//           400 { "error": "Category item for this item does not exist" }

import { query } from '../../shared/db';
import { getUsername } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  const username = getUsername(event);
  if (!username) {
    return fail('Not logged in', 401);
  }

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

  const categories = await query(
    'SELECT name FROM categories WHERE name = $1',
    [category]
  );
  if (categories.length === 0) {
    return fail('Category for this item does not exist');
  }

  let deleted: any[];
  try {
    deleted = await query(
      `DELETE FROM category_items
       WHERE category_name = $1 AND item_name = $2
       RETURNING item_name`,
      [category, name]
    );
  } catch (err: any) {
    if (err?.code === '23503') {
      return fail('Category item is in use by inventory or boxes and cannot be removed');
    }
    throw err;
  }

  if (deleted.length === 0) {
    return fail('Category item for this item does not exist');
  }

  return ok({
    category,
    name,
    message: 'Item successfully removed',
  });
};
