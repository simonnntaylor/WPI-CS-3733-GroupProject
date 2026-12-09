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
        const itemID = body?.itemID;

        //Check if the inputs are valid
        if (typeof boxID !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(boxID)) {
            return fail("Invalid box ID", 400);
        }
        
        if (typeof itemID !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemID)) {
            return fail("Invalid item ID", 400);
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
            `SELECT id FROM box_items
             WHERE box_ID = $1 AND id = $2`,
            [boxID, itemID]
        );

        if (item.length == 0) {
            return fail("Item does not exist", 400);
        }

        // Remove the item from the box
        const boxItem = await query(
            `DELETE FROM box_items
            WHERE box_id = $1 AND id = $2
            RETURNING id`,
            [boxID, itemID]
        );

        if (boxItem.length == 0) {
            return fail("Item does not exist in this box", 400);
        }
        
        return ok({ success: true }); 

    }

    catch (error) {
        console.error(error);
        return fail("Failed to remove item from box", 500);
    }
}