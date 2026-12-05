// GET /donor/searchDonationCenterByWishListCategory?category=Appliances
// No login required.
// Request:  no body. The category goes in the URL: ?category=Appliances
// Response: 200 { "donationCenters": [ { "center_name": "Center A", "street_address": "123 Main St", "latitude": 40.7128, "longitude": -74.0060 }, ... ] }
//           400 { "error": "Missing category name" }
// This is for a donor searching up which donation centers have a certain category of items on their wishlist.
// The frontend will call this when the donor is on the "Find a Donation Center" page and has selected a category from the dropdown.

import { query } from '../../shared/db';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Read the category name from the URL (?category=...).
  //    queryStringParameters is null when the URL has no ?..., hence the ?.
  const categoryName = (event.queryStringParameters?.category ?? '').trim();
  if (categoryName === '') {
    return fail('Missing category name');
  }

  // 2. Find every donation center with this category on its wish list.
  const donationCenters = await query(
    `SELECT donation_centers.name AS center_name, street_address, latitude, longitude
       FROM donation_centers
       JOIN wish_list ON donation_centers.name = wish_list.center_name
      WHERE wish_list.category_name = $1
      ORDER BY donation_centers.name`,
    [categoryName]
  );

  return ok({ donationCenters });
};
