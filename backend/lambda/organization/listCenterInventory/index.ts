// GET /organization/listCenterInventory?center=DC3733&page=1&pageSize=10
// Login required: only the organization can do this.
// Lets the organization see any donation center's inventory (the same list
// a center sees on its own dashboard), so it can fix or remove items.
// Request:  no body. Query parameters:
//   center    the donation center's name (required)
//   page      which page of inventory items, starting at 1. Default 1.
//   pageSize  how many items per page, 1 to 50. Default 10.
// Response: 200 {
//             "inventory": [ { "id": "...", "category": "Toys", "name": "Lego", "price": 15, "quantity": 2 }, ... ],
//             "page": 1, "pageSize": 10, "total": 23
//           }
//           400 { "error": "Donation center name is required" }
//           403 { "error": "Only the organization can view a center's inventory" }

import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Make sure the organization is logged in.
  const username = requireGroup(event, 'Organization');
  if (!username) {
    return fail("Only the organization can view a center's inventory", 403);
  }

  // 2. Read the query parameters (they come in as text, so turn the
  //    page numbers into numbers).
  const params = event.queryStringParameters ?? {};
  const center = typeof params.center === 'string' ? params.center.trim() : '';
  const page = Number(params.page ?? 1);
  const pageSize = Number(params.pageSize ?? 10);
  if (center === '') {
    return fail('Donation center name is required');
  }
  if (!Number.isInteger(page) || page < 1) {
    return fail('page must be a whole number of 1 or more');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return fail('pageSize must be a whole number from 1 to 50');
  }

  // 3. Get one page of this center's items, plus how many there are in total.
  const offset = (page - 1) * pageSize;
  const rows = await query(
    `SELECT id, category_name, item_name, price, quantity
       FROM inventory_items
      WHERE center_name = $1
      ORDER BY category_name, item_name, id
      LIMIT $2 OFFSET $3`,
    [center, pageSize, offset]
  );
  const countRows = await query(
    'SELECT COUNT(*) AS total FROM inventory_items WHERE center_name = $1',
    [center]
  );

  // 4. Send them back. Postgres gives numbers back as text, so convert them.
  return ok({
    inventory: rows.map((row: any) => ({
      id: row.id,
      category: row.category_name,
      name: row.item_name,
      price: Number(row.price),
      quantity: Number(row.quantity),
    })),
    page,
    pageSize,
    total: Number(countRows[0].total),
  });
};
