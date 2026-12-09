// Imports the functions needed to access the database
// and return API responses.
import { query } from '../../shared/db';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {

    let body;

    try {
        //Turning a JSON string into a JavaScript Object
        body = JSON.parse(event.body);
    }
    catch {
        return fail("Invalid request body", 400);
    }

    try {
        //Grab the information for the item being added
        const boxID = body?.boxID;
        const categoryName = body?.categoryName;
        const itemName = body?.itemName;
        const price = body?.price;
        const quantity = body?.quantity;

        //Check if the inputs are valid
        if (typeof boxID !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(boxID)) {
            return fail("Invalid box ID", 400);
        }

        if (typeof categoryName !== 'string' || !categoryName.trim()) {
            return fail("Category name is required", 400);
        }

        if (typeof itemName !== 'string' || !itemName.trim()) {
            return fail("Item name is required", 400);
        }

        if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
            return fail("Invalid price", 400);
        }

        if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 2147483647) {
            return fail("Invalid quantity", 400);
        }

        //Check to see if the box exists/grab it from the back end database
        const box = await query(
            'SELECT status FROM boxes WHERE id = $1',
            [boxID]
        );

        if (box.length == 0) {
            return fail("Box does not exist", 400);
        }

        //Make sure the box has not already been donated
        if (box[0].status !== 'open') {
            return fail("Box is no longer open", 400);
        }

        //Retrieve the allowed price range for the item
        const item = await query(
            `SELECT low_price, high_price FROM category_items
             WHERE category_name = $1 AND item_name = $2`,
            [categoryName, itemName]
        );

        if (item.length == 0) {
            return fail("Item does not exist", 400);
        }

        //Check if the price is within the allowed range
        if (price < Number(item[0].low_price) ||
            price > Number(item[0].high_price)) {
            return fail("Price is outside the allowed range", 400);
        }

        //Insert the item into the box
        const boxItem = await query(
            `INSERT INTO box_items
             (box_id, category_name, item_name, price, quantity)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [boxID, categoryName, itemName, price, quantity]
        );

        return ok({ itemID: boxItem[0].id });
    }
    catch (error) {
        console.error(error);
        return fail("Failed to add item to box", 500);
    }
}