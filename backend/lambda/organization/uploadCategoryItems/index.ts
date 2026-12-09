// POST /organization/uploadCategoryItems
// Login required (organization group checks are handled by the API flow).
// Request: { "category": "Furniture", "items": [{ "name": "Chair", "lowPrice": 10, "highPrice": 30 }] }

import { query } from '../../shared/db';
import { requireGroup } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
  const username = requireGroup(event, 'Organization');
  if (!username) {
    return fail('Only organizations can upload category items', 403);
  }

  let category: string;
  let items: unknown[];
  try {
    const body = JSON.parse(event.body ?? '{}');
    category = typeof body.category === 'string' ? body.category.trim() : '';
    items = Array.isArray(body.items) ? body.items : [];
  } catch {
    return fail('Request body must be valid JSON');
  }

  if (category === '') {
    return fail('Category is required');
  }
  if (items.length === 0) {
    return fail('At least one category item is required');
  }

  const categoryRows = await query(
    'SELECT name FROM categories WHERE name = $1',
    [category]
  );
  if (categoryRows.length === 0) {
    return fail('Category for this item does not exist yet');
  }

  const names: string[] = [];
  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object') {
      return fail('Category item name and prices are required');
    }

    const item = rawItem as Record<string, unknown>;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const lowPrice = item.lowPrice;
    const highPrice = item.highPrice;

    if (name === '') {
      return fail('Category item name is required');
    }
    if (!isPrice(lowPrice) || !isPrice(highPrice)) {
      return fail('Prices must be numbers of 0 or more');
    }
    if (lowPrice > highPrice) {
      return fail('Low price cannot exceed high price');
    }

    try {
      const inserted = await query(
        `INSERT INTO category_items (category_name, item_name, low_price, high_price)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (category_name, item_name) DO NOTHING
         RETURNING item_name`,
        [category, name, lowPrice, highPrice]
      );
      if (inserted.length === 0) {
        return fail(`Category item already exists: ${name}`);
      }
      names.push(name);
    } catch (err: any) {
      if (err?.code === '23503') {
        return fail('Category for this item does not exist yet');
      }
      throw err;
    }
  }

  return ok({
    names,
    message: names.length === 1
      ? 'Item successfully added'
      : 'Items successfully added',
  });
};

function isPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
