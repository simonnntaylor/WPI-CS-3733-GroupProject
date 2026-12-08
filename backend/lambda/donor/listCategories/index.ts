// GET /donor/listCategories
// No login required.
// Request:  no body or URL inputs.
// Response: 200 { "categories": ["Appliances", "Clothing", "Toys"] }
// The donor page uses this to fill the "Wish List Item" dropdown, so donors
// can only pick categories that really exist.

import { query } from '../../shared/db';
import { ok } from '../../shared/response';

export const handler = async (event: any) => {
  const rows = await query(`SELECT name FROM categories ORDER BY name`);

  // Send just the names: ["Appliances", "Clothing", ...]
  return ok({ categories: rows.map((row) => row.name) });
};
