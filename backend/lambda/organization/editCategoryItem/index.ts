// POST /organization/editCategoryItem
// Login required (any logged-in user, group is NOT checked for now).
// Request:  { "category": "Furniture", "name": "Chair", "lowPrice": 15.0, "highPrice": 40.0 }
// Response: 200 { "category": "Furniture", "name": "Chair", "lowPrice": 15, "highPrice": 40,
//                 "message": "Category item successfully updated" }
//           400 { "error": "Category and item name are required" }
//           400 { "error": "Prices must be numbers of 0 or more" }
//           400 { "error": "Low price cannot exceed high price" }
//           400 { "error": "Category Item requested not found" }
//
// Only the price range can be edited. Item names are permanent (see
// db/schema.sql): inventory rows point at (category, item name), so to
// rename an item, remove it and add it again.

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

  // 4. Update the prices. DSQL has no triggers, so we set updated_at
  //    ourselves. RETURNING gives back the changed row, so no rows means
  //    there is no item with that category + name.
  const updated = await query(
    `UPDATE category_items
        SET low_price = $3, high_price = $4, updated_at = now()
      WHERE category_name = $1 AND item_name = $2
      RETURNING item_name`,
    [category, name, lowPrice, highPrice]
  );
  if (updated.length === 0) {
    return fail('Category Item requested not found');
  }

  return ok({ category, name, lowPrice, highPrice, message: 'Category item successfully updated' });
};

// True if `value` is a usable price: a real number (not NaN/Infinity) that
// is 0 or more.
function isPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
