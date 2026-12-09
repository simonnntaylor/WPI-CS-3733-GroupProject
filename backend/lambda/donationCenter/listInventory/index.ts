// GET /donationCenter/listInventory?page=1&pageSize=10
// Login required (Cognito authorizer).
// Request:  no body. Query parameters (both optional):
//   page      which page of inventory items, starting at 1. Default 1.
//   pageSize  how many items per page, 1 to 50. Default 10.
// Response: 200 {
//             "inventory": [ { "id": "...", "category": "Toys", "name": "Lego", "price": 15, "quantity": 2 }, ... ],
//             "page": 1,
//             "pageSize": 10,
//             "total": 23
//           }
//           400 { "error": "page must be a whole number of 1 or more" }
//           400 { "error": "pageSize must be a whole number from 1 to 50" }
//           401 { "error": "Not logged in" }

import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  const centerName = requireGroup(event, 'DonationCenter');
  if (!centerName) {
    return fail('Only donation centers can view inventory', 403);
  }

  const params = event.queryStringParameters ?? {};
  const page = Number(params.page ?? 1);
  const pageSize = Number(params.pageSize ?? 10);

  if (!Number.isInteger(page) || page < 1) {
    return fail('page must be a whole number of 1 or more');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return fail('pageSize must be a whole number from 1 to 50');
  }

  const offset = (page - 1) * pageSize;

  const inventoryRows = await query(
    `SELECT id, category_name, item_name, price, quantity
       FROM inventory_items
      WHERE center_name = $1
      ORDER BY category_name, item_name, id
      LIMIT $2 OFFSET $3`,
    [centerName, pageSize, offset]
  );

  const countRows = await query(
    `SELECT COUNT(*) AS total FROM inventory_items WHERE center_name = $1`,
    [centerName]
  );

  const total = Number(countRows[0].total);

  return ok({
    inventory: inventoryRows.map((row) => ({
      id: row.id,
      category: row.category_name,
      name: row.item_name,
      price: Number(row.price),
      quantity: Number(row.quantity),
    })),
    page,
    pageSize,
    total,
  });
};
