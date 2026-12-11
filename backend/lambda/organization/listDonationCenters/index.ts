// GET /organization/listDonationCenters?page=1&pageSize=5
// Use case: List DonationCenters (initiated by the Organization).
// Login required: only the organization can do this.
// Request:  no body. Both URL inputs are optional:
//   page      which page of results, starting at 1. Default 1.
//   pageSize  how many centers per page, 1 to 50. Default 5.
// Response: 200 {
//             "centers": [ { "name": "DC3733", "address": "100 Institute Rd",
//                            "latitude": 42.2766, "longitude": -71.808,
//                            "totalItems": 3, "totalValue": 45.5 }, ... ],
//             "page": 1,
//             "pageSize": 5,
//             "total": 12          // how many centers there are, across ALL pages
//           }
//           400 { "error": "page must be a whole number of 1 or more" }
//           400 { "error": "pageSize must be a whole number from 1 to 50" }
//           403 { "error": "Only the organization can list donation centers" }
// Unlike the donor version (donor/listDonationCenters), this one also shows
// each center's total number of items and total $ value of its inventory.

import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Make sure the organization is logged in (not a donation center).
  const username = requireGroup(event, 'Organization');
  if (!username) {
    return fail('Only the organization can list donation centers', 403);
  }

  // 2. Read page and pageSize from the URL (?page=...&pageSize=...).
  //    queryStringParameters is null when the URL has no ?..., hence the ??.
  const params = event.queryStringParameters ?? {};
  const page = Number(params.page ?? 1);
  const pageSize = Number(params.pageSize ?? 5);

  if (!Number.isInteger(page) || page < 1) {
    return fail('page must be a whole number of 1 or more');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return fail('pageSize must be a whole number from 1 to 50');
  }

  // How many centers to skip: page 1 skips 0, page 2 skips pageSize, ...
  const offset = (page - 1) * pageSize;

  // 3. Get one page of centers with their inventory totals (same query as
  //    organization/showDashboard, plus LIMIT/OFFSET for the page).
  //    LEFT JOIN keeps centers that have no inventory yet (their SUMs are
  //    NULL, so COALESCE turns them into 0). GROUP BY gives one row per center.
  const centerRows = await query(
    `SELECT dc.name, dc.street_address, dc.latitude, dc.longitude,
            COALESCE(SUM(i.quantity), 0)           AS total_items,
            COALESCE(SUM(i.price * i.quantity), 0) AS total_value
       FROM donation_centers dc
       LEFT JOIN inventory_items i ON i.center_name = dc.name
      GROUP BY dc.name, dc.street_address, dc.latitude, dc.longitude
      ORDER BY dc.name
      LIMIT $1 OFFSET $2`,
    [pageSize, offset]
  );

  // 4. Count every center, so the page can show "Page 1 of 3".
  const countRows = await query(`SELECT COUNT(*) AS total FROM donation_centers`);
  const total = Number(countRows[0].total);

  // 5. Send it back. pg returns numeric/SUM/COUNT values as strings
  //    ("15", "176.00"), so convert them with Number().
  return ok({
    centers: centerRows.map((row) => ({
      name: row.name,
      address: row.street_address,
      latitude: row.latitude == null ? null : Number(row.latitude),
      longitude: row.longitude == null ? null : Number(row.longitude),
      totalItems: Number(row.total_items),
      totalValue: Number(row.total_value),
    })),
    page,
    pageSize,
    total,
  });
};
