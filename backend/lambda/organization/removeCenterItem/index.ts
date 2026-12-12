// POST /organization/removeCenterItem
// Login required: only the organization can do this.
// Removes one item (one row) from a donation center's inventory.
// Request:  { "center": "DC3733", "id": "<the inventory item's id>" }
// Response: 200 { "id": "...", "message": "Item removed from DC3733" }
//           400 { "error": "Donation center and item id are required" }
//           400 { "error": "Item not found in this center's inventory" }
//           403 { "error": "Only the organization can remove items from a center" }

import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  // 1. Make sure the organization is logged in.
  const username = requireGroup(event, 'Organization');
  if (!username) {
    return fail('Only the organization can remove items from a center', 403);
  }

  // 2. Read the center name and the item's id from the request body.
  let center: string;
  let id: string;
  try {
    const body = JSON.parse(event.body ?? '{}');
    center = typeof body.center === 'string' ? body.center.trim() : '';
    id = typeof body.id === 'string' ? body.id.trim() : '';
  } catch {
    return fail('Request body must be valid JSON');
  }
  if (center === '' || id === '') {
    return fail('Donation center and item id are required');
  }
  // Inventory ids are UUIDs. Checking the format first means a bad id gives
  // a normal error instead of a database error.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return fail("Item not found in this center's inventory");
  }

  // 3. Delete it. Checking center_name too makes sure the item really
  //    belongs to that center. No rows back means nothing was deleted.
  const deleted = await query(
    'DELETE FROM inventory_items WHERE id = $1 AND center_name = $2 RETURNING id',
    [id, center]
  );
  if (deleted.length === 0) {
    return fail("Item not found in this center's inventory");
  }

  return ok({ id, message: `Item removed from ${center}` });
};
