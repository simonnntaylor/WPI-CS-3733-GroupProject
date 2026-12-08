// POST /organization/addCategoryItem
// Login required (any logged-in user, group is NOT checked for now).
// Add category Item to the database. The request body is JSON like:
//   { "category": "Furniture", "name": "Chair", "lowPrice": 15.00, "highPrice": 25.00 }
// The response is 200 with the same JSON plus a message, or 400 with an error:
//   200 { "category": "Furniture", "name": "Chair", "lowPrice": 15, "highPrice": 25,
//         "message": "Category item successfully added" }
//   400 { "error": "Category and item name are required" }
//   400 { "error": "Prices must be numbers of 0 or more" }
//   400 { "error": "Low price cannot exceed high price" }
//   400 { "error": "Category for this item does not exist yet" }
//   400 { "error": "Category item already exists" }

import { query } from '../../shared/db';
import { getUsername } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Make sure someone is logged in.
  //    TEMPORARY: group check turned off. Later: requireGroup(event, 'Organization').
  const username = getUsername(event);
  if (!username) {
    return fail('Not logged in', 401);
  }

  // 2. Read the inputs from the request body.
  //    event.body is a STRING of JSON, like '{"category":"Furniture",...}'
  let category: string;
  let name: string;
  let lowPrice: unknown;
  let highPrice: unknown;
  try {
    const body = JSON.parse(event.body ?? '{}');
    category = typeof body.category === 'string' ? body.category.trim() : '';
    name = typeof body.name === 'string' ? body.name.trim() : '';
    lowPrice = body.lowPrice;
    highPrice = body.highPrice;
  } catch {
    return fail('Request body must be valid JSON');
  }

  // 3. Check the inputs.
  if (category === '' || name === '') {
    return fail('Category and item name are required');
  }
  // Prices must be real numbers (not "15" or missing), and not negative.
  if (!isPrice(lowPrice) || !isPrice(highPrice)) {
    return fail('Prices must be numbers of 0 or more');
  }
  if (lowPrice > highPrice) {
    return fail('Low price cannot exceed high price');
  }

  // 4. Add it. (category, item name) is the primary key, so a duplicate hits
  //    ON CONFLICT and inserts nothing: RETURNING then gives back no rows.
  let inserted: any[];
  try {
    inserted = await query(
      `INSERT INTO category_items (category_name, item_name, low_price, high_price)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (category_name, item_name) DO NOTHING
       RETURNING item_name`,
      [category, name, lowPrice, highPrice]
    );
  } catch (err: any) {
    // 23503 = foreign key violation: there's no category with that name.
    if (err?.code === '23503') {
      return fail('Category for this item does not exist yet');
    }
    throw err;
  }
  if (inserted.length === 0) {
    return fail('Category item already exists');
  }

  return ok({ category, name, lowPrice, highPrice, message: 'Category item successfully added' });
};

// True if `value` is a usable price: a real number (not NaN/Infinity) that
// is 0 or more.
function isPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
