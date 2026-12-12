// POST /organization/removeCategory
// Login required (Organization group).
// Request:  { "name": "Appliances" }
// Response: 200 { "name": "Appliances", "message": "Category successfully removed" }
//           400 { "error": "Category not found" }
//           400 { "error": "Category is still in a donation center's inventory. Remove those items first." }
//           403 { "error": "Only organizations can remove categories" }
//
// Removing a category also removes its category items and any wish list
// entries for it (ON DELETE CASCADE in db/schema.sql). It is blocked while
// any center's INVENTORY still uses one of its items (ON DELETE RESTRICT):
// the organization can remove those items from the center first.
//
// Donor boxes (box_items) keep a copy of every item that was ever donated,
// and they would block this too. Those are just old records, so we delete
// the category's box items first, in the same transaction as the category.
// If the inventory still blocks it, the transaction is undone and nothing
// is deleted.

import { transaction } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  const orgUsername = requireGroup(event, 'Organization');
  if (!orgUsername) {
    return fail('Only organizations can remove categories', 403);
  }

  // 2. Read the category name from the request body.
  let name: string;
  try {
    const body = JSON.parse(event.body ?? '{}');
    name = typeof body.name === 'string' ? body.name.trim() : '';
  } catch {
    return fail('Request body must be valid JSON');
  }
  if (name === '') {
    return fail('Category not found'); // an empty name can never match
  }

  // 3. In one transaction (all or nothing):
  //    a. delete the old donor box items in this category
  //    b. delete the category. RETURNING gives back the deleted row, so no
  //       rows means there was no category with that name.
  let deleted: any[];
  try {
    deleted = await transaction(async (client) => {
      await client.query('DELETE FROM box_items WHERE category_name = $1', [name]);
      const result = await client.query('DELETE FROM categories WHERE name = $1 RETURNING name', [name]);
      return result.rows;
    });
  } catch (err: any) {
    // 23503 = foreign key violation: a center's inventory still uses an item
    // in this category, so the database refuses (ON DELETE RESTRICT) and the
    // whole transaction is undone.
    if (err?.code === '23503') {
      return fail("Category is still in a donation center's inventory. Remove those items first.");
    }
    throw err;
  }
  if (deleted.length === 0) {
    return fail('Category not found');
  }

  return ok({ name, message: 'Category successfully removed' });
};
