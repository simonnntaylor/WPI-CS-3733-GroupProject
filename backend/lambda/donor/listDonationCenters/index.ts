// GET /donor/listDonationCenters?page=1&pageSize=10
// Use case: List DonationCenters (initiated by a Donor).
// No login required.
// Request:  no body. Both URL inputs are optional:
//   page      which page of results, starting at 1. Default 1.
//   pageSize  how many centers per page, 1 to 50. Default 10.
// Response: 200 {
//             "donationCenters": [ { "name": "Worcester Food Pantry", "address": "100 Institute Rd, Worcester, MA 01609", "latitude": "42.274600", "longitude": "-71.806300" }, ... ],
//             "page": 1,
//             "pageSize": 10,
//             "total": 23          // how many centers there are, across ALL pages
//           }
//           400 { "error": "page must be a whole number of 1 or more" }
//           400 { "error": "pageSize must be a whole number from 1 to 50" }
// Pagination: instead of sending every center at once, we send one page
// (e.g. 10 centers) and the frontend asks for page 2, 3, ... as needed.

import { query } from '../../shared/db';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Read page and pageSize from the URL (?page=...&pageSize=...).
  //    queryStringParameters is null when the URL has no ?..., hence the ??.
  const params = event.queryStringParameters ?? {};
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

  // 2. Get one page of centers, sorted by name so the pages stay in order.
  //    latitude/longitude are included so the page can link to directions.
  const donationCenters = await query(
    `SELECT name, street_address AS address, latitude, longitude
       FROM donation_centers
      ORDER BY name
      LIMIT $1 OFFSET $2`,
    [pageSize, offset]
  );

  // 3. Count every center, so the frontend can show "Page 1 of 3".
  //    COUNT(*) comes back as a string, so turn it into a number.
  const countRows = await query(`SELECT COUNT(*) AS total FROM donation_centers`);
  const total = Number(countRows[0].total);

  return ok({ donationCenters, page, pageSize, total });
};
