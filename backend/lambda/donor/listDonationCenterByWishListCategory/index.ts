// POST /donor/listDonationCenterByWishListCategory
// No login required
// Request:  { "categoryName": "Appliances" }
// Response: 200 { "donationCenters": [ { "center_name": "Center A", "street_address": "123 Main St", "latitude": 40.7128, "longitude": -74.0060 }, ... ] }
//           400 { "error": "Missing category name" }
//           400 { "error": "Invalid request body" }
// This is for a donor searching up which donation centers have a certain category of items on their wishlist.
// The frontend will call this when the donor is on the "Find a Donation Center" page and has selected a category from the dropdown.

import { query } from '../../shared/db';
import { ok, fail } from '../../shared/response';

export async function handler(event: any) {
  // TODO 1. Parse the request body as JSON and extract the category name.
  //   - If the body is missing or not valid JSON, return fail('Invalid request body', 400).
  //   - If the category name is missing or empty, return fail('Missing category name', 400).
    let categoryName: string;
    try {
        const body = JSON.parse(event.body || '{}');
        categoryName = body.categoryName;
        if (!categoryName) {
            return fail('Missing category name', 400);
        }
    } catch (error) {
        return fail('Invalid request body', 400);
    }

  // TODO 2. Query the database for donation centers that have this category in their wish list.
  //   - Table: wish_list. Columns: center_name, category_name.
  //   - WHERE category_name = $1, pass [categoryName] as the params.
  //   - SELECT center_name, street_address, latitude, longitude FROM donation_centers
  //     JOIN wish_list ON donation_centers.name = wish_list.center_name
  //     WHERE wish_list.category_name = $1
  //     ORDER BY donation_centers.name
    const donationCenters = await query(
        `SELECT donation_centers.name AS center_name, street_address, latitude, longitude
         FROM donation_centers
         JOIN wish_list ON donation_centers.name = wish_list.center_name
         WHERE wish_list.category_name = ?
         ORDER BY donation_centers.name`,
        [categoryName]
    );

  // TODO 3. Return the list of donation centers as JSON.
  return ok({ donationCenters });
}