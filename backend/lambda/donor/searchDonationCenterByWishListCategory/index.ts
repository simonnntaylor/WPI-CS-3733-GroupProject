// GET /donor/searchDonationCenterByWishListCategory?category=CS3733Swag&item=X7&page=1&pageSize=10
// Use case: Search DonationCenters by WishList (initiated by a Donor).
// No login required.
// Request:  no body. Everything goes in the URL:
//   category  the category of the wish list item, e.g. CS3733Swag (required)
//   item      the category item, e.g. X7 (required)
//   page      which page of results, starting at 1. Default 1.
//   pageSize  how many centers per page, 1 to 50. Default 10.
// Response: 200 {
//             "donationCenters": [ { "name": "DC3733", "address": "100 Institute Rd", "latitude": "42.276663", "longitude": "-71.807991" }, ... ],
//             "page": 1,
//             "pageSize": 10,
//             "total": 2          // centers matching, across ALL pages
//           }
//           400 { "error": "Category and item are required" }
//           400 { "error": "page must be a whole number of 1 or more" }
//           400 { "error": "pageSize must be a whole number from 1 to 50" }
// To list ALL centers (no search), the donor page uses donor/listDonationCenters.
// Pagination: instead of sending every center at once, we send one page
// (e.g. 10 centers) and the frontend asks for page 2, 3, ... as needed.

import { query } from '../../shared/db';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Read the inputs from the URL (?category=...&item=...&page=...).
  //    queryStringParameters is null when the URL has no ?..., hence the ??.
  const params = event.queryStringParameters ?? {};
  const categoryName = (params.category ?? '').trim();
  const itemName = (params.item ?? '').trim();
  const page = Number(params.page ?? 1);
  const pageSize = Number(params.pageSize ?? 10);

  if (categoryName === '' || itemName === '') {
    return fail('Category and item are required');
  }
  if (!Number.isInteger(page) || page < 1) {
    return fail('page must be a whole number of 1 or more');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return fail('pageSize must be a whole number from 1 to 50');
  }

  // How many centers to skip: page 1 skips 0, page 2 skips pageSize, ...
  const offset = (page - 1) * pageSize;

  // 2. Get one page of centers whose wish list has this item.
  //    wish_list_items has one row per center + category + item, so the JOIN
  //    gives each matching center once. The column names match
  //    donor/listDonationCenters, so the page can show both the same way.
  const donationCenters = await query(
    `SELECT donation_centers.name, street_address AS address, latitude, longitude
       FROM donation_centers
       JOIN wish_list_items ON donation_centers.name = wish_list_items.center_name
      WHERE wish_list_items.category_name = $1 AND wish_list_items.item_name = $2
      ORDER BY donation_centers.name
      LIMIT $3 OFFSET $4`,
    [categoryName, itemName, pageSize, offset]
  );

  // 3. Count how many centers match in total (so the page can show
  //    "Page 1 of 3"). COUNT(*) comes back as a string, so use Number().
  const countRows = await query(
    `SELECT COUNT(*) AS total FROM wish_list_items WHERE category_name = $1 AND item_name = $2`,
    [categoryName, itemName]
  );
  const total = Number(countRows[0].total);

  return ok({ donationCenters, page, pageSize, total });
};
