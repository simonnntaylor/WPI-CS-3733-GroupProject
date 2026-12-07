// GET /donor/searchDonationCenterByWishListCategory?category=Appliances&page=1&pageSize=10
// No login required.
// Request:  no body. Everything goes in the URL, and all of it is optional:
//   category  only centers with this category on their wish list.
//             Leave it out to get every donation center.
//   page      which page of results, starting at 1. Default 1.
//   pageSize  how many centers per page, 1 to 50. Default 10.
// Response: 200 {
//             "donationCenters": [ { "center_name": "Center A", "street_address": "123 Main St", "latitude": 40.7128, "longitude": -74.0060 }, ... ],
//             "page": 1,
//             "pageSize": 10,
//             "total": 23          // centers matching, across ALL pages
//           }
//           400 { "error": "page must be a whole number of 1 or more" }
//           400 { "error": "pageSize must be a whole number from 1 to 50" }
// This is for a donor searching up which donation centers have a certain category of items on their wishlist.
// Pagination: instead of sending every center at once, we send one page
// (e.g. 10 centers) and the frontend asks for page 2, 3, ... as needed.

import { query } from '../../shared/db';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Read the inputs from the URL (?category=...&page=...&pageSize=...).
  //    queryStringParameters is null when the URL has no ?..., hence the ?.
  const params = event.queryStringParameters ?? {};
  const categoryName = (params.category ?? '').trim();
  const page = Number(params.page ?? 1);
  const pageSize = Number(params.pageSize ?? 10);

  if (!Number.isInteger(page) || page < 1) {
    return fail('page must be a whole number of 1 or more');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return fail('pageSize must be a whole number from 1 to 50');
  }

  // How many centers to skip: page 1 skips 0, page 2 skips pageSize, ...
  const offset = (page - 1) * pageSize;

  // 2. Get one page of centers, plus how many match in total (so the
  //    frontend can show "Page 1 of 3").
  //    No category: every center. With a category: only centers whose wish
  //    list has it (wish_list has one row per center + category).
  let donationCenters;
  let countRows;
  if (categoryName === '') {
    donationCenters = await query(
      `SELECT name AS center_name, street_address, latitude, longitude
         FROM donation_centers
        ORDER BY name
        LIMIT $1 OFFSET $2`,
      [pageSize, offset]
    );
    countRows = await query(`SELECT COUNT(*) AS total FROM donation_centers`);
  } else {
    donationCenters = await query(
      `SELECT donation_centers.name AS center_name, street_address, latitude, longitude
         FROM donation_centers
         JOIN wish_list ON donation_centers.name = wish_list.center_name
        WHERE wish_list.category_name = $1
        ORDER BY donation_centers.name
        LIMIT $2 OFFSET $3`,
      [categoryName, pageSize, offset]
    );
    countRows = await query(
      `SELECT COUNT(*) AS total FROM wish_list WHERE category_name = $1`,
      [categoryName]
    );
  }

  // COUNT(*) comes back as a string, so turn it into a number.
  const total = Number(countRows[0].total);

  return ok({ donationCenters, page, pageSize, total });
};
