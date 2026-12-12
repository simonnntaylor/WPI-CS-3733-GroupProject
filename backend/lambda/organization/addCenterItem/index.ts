// POST /organization/addCenterItem
// Login required: only the organization can do this.
// Adds an item straight to a donation center's inventory (without a donor's
// box), e.g. to fix a center's inventory.
// Request:  { "center": "DC3733", "category": "Toys", "name": "Lego", "price": 15, "quantity": 2 }
// Response: 200 { "id": "...", "message": "Item added to DC3733" }
//           400 { "error": "Donation center, category and item are required" }
//           400 { "error": "Price must be a number of 0 or more" }
//           400 { "error": "Quantity must be a whole number of 1 or more" }
//           400 { "error": "Donation center not found" }
//           400 { "error": "Category item not found" }
//           400 { "error": "Price must be between $X and $Y" }
//           403 { "error": "Only the organization can add items to a center" }

import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Make sure the organization is logged in.
  const username = requireGroup(event, 'Organization');
  if (!username) {
    return fail('Only the organization can add items to a center', 403);
  }

  // 2. Read the inputs from the request body.
  let center: string;
  let category: string;
  let name: string;
  let price: unknown;
  let quantity: unknown;
  try {
    const body = JSON.parse(event.body ?? '{}');
    center = typeof body.center === 'string' ? body.center.trim() : '';
    category = typeof body.category === 'string' ? body.category.trim() : '';
    name = typeof body.name === 'string' ? body.name.trim() : '';
    price = body.price;
    quantity = body.quantity;
  } catch {
    return fail('Request body must be valid JSON');
  }

  // 3. Check the inputs.
  if (center === '' || category === '' || name === '') {
    return fail('Donation center, category and item are required');
  }
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    return fail('Price must be a number of 0 or more');
  }
  if (!Number.isInteger(quantity) || (quantity as number) < 1) {
    return fail('Quantity must be a whole number of 1 or more');
  }

  // 4. Make sure the center and the category item exist, and the price is
  //    inside the item's allowed range (same rule as a donor's box).
  const centers = await query('SELECT name FROM donation_centers WHERE name = $1', [center]);
  if (centers.length === 0) {
    return fail('Donation center not found');
  }
  const items = await query(
    `SELECT low_price, high_price FROM category_items
      WHERE category_name = $1 AND item_name = $2`,
    [category, name]
  );
  if (items.length === 0) {
    return fail('Category item not found');
  }
  const low = Number(items[0].low_price);
  const high = Number(items[0].high_price);
  if (price < low || price > high) {
    return fail(`Price must be between $${low} and $${high}`);
  }

  // 5. Add it to the center's inventory.
  const inserted = await query(
    `INSERT INTO inventory_items (center_name, category_name, item_name, price, quantity)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [center, category, name, price, quantity]
  );

  return ok({ id: inserted[0].id, message: `Item added to ${center}` });
};
