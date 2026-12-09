// Imports the functions needed to access the database,
// get the logged-in user, and return API responses.
import { query } from '../../shared/db';
import { ok, fail } from '../../shared/response';

export const handler = async (event: any) => {

    try{
        //Turning a JSON string into a Java Script Object
        let body = JSON.parse(event.body);

        //Grab the donation center name
        const name = body.donationCenterName;

        //Insert a new box into the database
        const box = await query(
            'INSERT INTO boxes (center_name) VALUES ($1) RETURNING id',
            [name]
        )

        return ok({ boxID: box[0].id });
    }

    catch{
        return fail("No Box", 400);
    }
}