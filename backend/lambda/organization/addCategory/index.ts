// POST /organization/addCategory
// Login required (Organization group).
// Request:  { "name": "Appliances" }
// Response: 200 { "name": "Appliances", "message": "Category successfully added" }
//           400 { "error": "Category name can't be an empty string" }
//           400 { "error": "Category already exists" }
//           403 { "error": "Only organizations can add categories" }

import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  const organization = requireGroup(event, 'Organization');
  if (!organization) {
    return fail('Only organizations can add categories', 403);
  }

  // 2. Read the category name from the request body.
  //    event.body is a STRING of JSON, like '{"name":"Appliances"}'
  let name: string;
  try {
    const body = JSON.parse(event.body ?? '{}');
    name = typeof body.name === 'string' ? body.name.trim() : '';
  } catch {
    return fail('Request body must be valid JSON');
  }
  if (name === '') {
    return fail("Category name can't be an empty string");
  }

  // 3. Add it. Category names are the primary key, so a duplicate name hits
  //    ON CONFLICT and inserts nothing: RETURNING then gives back no rows.
  const inserted = await query(
    `INSERT INTO categories (name, organization_username)
     VALUES ($1, $2)
     ON CONFLICT (name) DO NOTHING
     RETURNING name`,
    [name, organization]
  );
  if (inserted.length === 0) {
    return fail('Category already exists');
  }

  return ok({ name, message: 'Category successfully added' });
};
