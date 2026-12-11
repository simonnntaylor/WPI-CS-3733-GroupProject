import { query } from '../../shared/db';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {
    try {
        const categoryName = event.queryStringParameters?.categoryName;

        if (typeof categoryName !== 'string' || !categoryName.trim()) {
            return fail("Category name is required", 400);
        }

        //Retrieve all items within the selected category
        const items = await query(
            `SELECT item_name, low_price, high_price
             FROM category_items
             WHERE category_name = $1
             ORDER BY item_name`,
            [categoryName]
        );

        return ok({ items });
    }
    catch (error) {
        console.error(error);
        return fail("Failed to retrieve category items", 500);
    }
}