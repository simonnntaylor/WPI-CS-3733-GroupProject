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
        //Grab the donation center name
        const name = body?.donationCenterName;

        //Check if the name is valid
        if (typeof name !== 'string' || !name.trim()) {
            return fail("Donation Center name is required", 400);
        }

        //Check to see if the donation center exists
        const center = await query(
            'SELECT name FROM donation_centers WHERE name = $1',
            [name]
        );

        if (center.length == 0) {
            return fail("Donation Center does not exist", 400);
        }

        //Insert a new box into the database
        const box = await query(
            'INSERT INTO boxes (center_name) VALUES ($1) RETURNING id',
            [name]
        );

        return ok({ boxID: box[0].id });
    }
    catch (error) {
        console.error(error);
        return fail("Failed to create box", 500);
    }
}