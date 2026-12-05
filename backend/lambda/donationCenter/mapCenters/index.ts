import { query } from "../../shared/db";
import { ok } from "../../shared/response";

export const handler = async (event: any) => {
  const centerRows = await query(
    "SELECT name, latitude, longitude FROM donation_centers",
  );

  return ok({
    donationCenters: centerRows.map((row: any) => ({
      name: row.name,
      latitude: row.latitude,
      longitude: row.longitude,
    })),
  });
};
