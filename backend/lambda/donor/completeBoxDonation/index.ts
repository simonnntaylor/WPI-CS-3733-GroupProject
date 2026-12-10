import { query, transaction } from '../../shared/db';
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
        //Grab the ID of the box being donated
        const boxID = body?.boxID;

        //Check if the box ID is valid
        if (typeof boxID !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(boxID)) {
            return fail("Invalid box ID", 400);
        }

        //Retrieve the box from the backend database
        const box = await query(
            'SELECT status, center_name FROM boxes WHERE id = $1',
            [boxID]
        );

        //Make sure the box exists
        if (box.length === 0) {
            return fail("Box does not exist", 400);
        }

        //Make sure the box has not already been donated
        if (box[0].status !== 'open') {
            return fail("Box is no longer open", 400);
        }

        //Retrieve all items currently inside the box
        const items = await query(
            `SELECT category_name, item_name, price, quantity
             FROM box_items
             WHERE box_id = $1`,
            [boxID]
        );

        //Make sure the box contains at least one item
        if (items.length === 0) {
            return fail("Box is empty", 400);
        }

        //Complete the donation within a single database transaction
        await transaction(async (client) => {

            //Mark the box as donated and prevent duplicate donations
            const result = await client.query(
                `UPDATE boxes
                SET status = 'donated',
                    donated_at = now(),
                    updated_at = now()
                WHERE id = $1 AND status = 'open'
                RETURNING id`,
                [boxID]
            );

            //Make sure the box was successfully updated
            if (result.rows.length === 0) {
                throw new Error("Box is no longer open");
            }

            //Copy all items from the box into the donation center's inventory
            await client.query(
                `INSERT INTO inventory_items
                (center_name, category_name, item_name, price, quantity)
                SELECT $1, category_name, item_name, price, quantity
                FROM box_items
                WHERE box_id = $2`,
                [box[0].center_name, boxID]
            );
        });

        //Return the successful donation information
        return ok({
            success: true,
            boxID: boxID,
            donationCenter: box[0].center_name,
            items: items
        });
    }

    catch (error) {
        console.error(error);
        return fail("Failed to complete box donation", 500);
    }
}