// Imports the functions needed to access the database,
// get the logged-in user, and return API responses.
import { query } from '../../shared/db';
import { getUsername } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

// Runs when the donation center registration API is called
export const handler = async (event: any) => {

    // Gets the username of the currently logged-in user
    const username = getUsername(event);

    // Makes sure the user is actually logged in
    if (!username) {
        return fail('Not logged in', 401);
    }

    // Gets the user's account information from Cognito
    const claims = event.requestContext?.authorizer?.claims;

    // Makes sure the user signed up as a donation center
    // and not as an organization
    if (claims?.['custom:accountType'] !== 'DonationCenter') {
        return fail('Not a donation center account', 403);
    }

    // Gets the information sent by the frontend
    let body;

    // Converts the request body from JSON into an object
    // and returns an error if it cannot be read
    try {
        body = JSON.parse(event.body || '{}');
    } catch {
        return fail('Invalid request body', 400);
    }

    // Gets the address entered during signup
    const address = body?.address;

    // Makes sure the address exists and is not empty
    if (typeof address !== 'string' || !address.trim()) {
        return fail('Address is required', 400);
    }

    // Gets the existing organization from the database
    const organizations = await query(
        'SELECT username FROM organizations'
    );

    // Makes sure there is exactly one organization
    // for the donation center to be assigned to
    if (organizations.length !== 1) {
        return fail('Expected exactly one organization', 400);
    }

    // Gets the organization's username so we can link
    // the donation center to it in the database
    const organizationUsername = organizations[0].username;

    // Adds the donation center to the database using its
    // username, assigned organization, and street address.
    // If the donation center already exists, nothing is added.
    await query(
        `INSERT INTO donation_centers
        (name, organization_username, street_address)
        VALUES ($1, $2, $3)
        ON CONFLICT (name) DO NOTHING`,
        [username, organizationUsername, address.trim()]
    );

    // Tells the frontend that registration was successful
    return ok({
        message: 'Donation center registered successfully'
    });
};