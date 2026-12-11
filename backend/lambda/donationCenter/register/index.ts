// POST /donationCenter/register
// Login required: the center has just signed up in Cognito and logged in.
// Request:  { "address": "100 Institute Road, Worcester, MA" }
// Response: 200 { "message": "Donation center registered successfully",
//                 "latitude": 42.2731, "longitude": -71.8112 }
//           (latitude/longitude are null and there's a "warning" if the
//            address couldn't be found on the map)
//
// Does three things:
//   1. Looks up the address's GPS location (latitude, longitude).
//   2. Adds the center to the donation_centers table.
//   3. Puts the center's login in the "DonationCenter" Cognito group, which
//      the center dashboard endpoints check for.

// Imports the functions needed to access the database,
// get the logged-in user, and return API responses.
import {
    CognitoIdentityProviderClient,
    AdminAddUserToGroupCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { query } from '../../shared/db';
import { getUsername } from '../../shared/auth';
import { ok, fail } from '../../shared/response';

// Talks to Cognito (the login system).
const cognito = new CognitoIdentityProviderClient({});

// Looks up the GPS location of a street address using the free US Census
// geocoder (no account or key needed). Returns { latitude, longitude },
// or null if the address can't be found.
// Docs: https://geocoding.geo.census.gov/geocoder/
async function findLocation(address: string) {
    try {
        const url =
            'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress' +
            '?benchmark=Public_AR_Current&format=json&address=' +
            encodeURIComponent(address);
        const response = await fetch(url);
        const data: any = await response.json();

        // The first match is the best one. Its coordinates are x = longitude
        // and y = latitude.
        const match = data?.result?.addressMatches?.[0];
        if (!match) {
            return null;
        }
        return { latitude: match.coordinates.y, longitude: match.coordinates.x };
    } catch {
        // The lookup service is down or sent something unexpected.
        return null;
    }
}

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

    // Looks up the GPS location of the address. If it can't be found,
    // the center is still registered, just without a spot on the map.
    const location = await findLocation(address.trim());
    const latitude = location ? location.latitude : null;
    const longitude = location ? location.longitude : null;

    // Adds the donation center to the database using its
    // username, assigned organization, street address and GPS location.
    // If the donation center already exists, nothing is added.
    await query(
        `INSERT INTO donation_centers
        (name, organization_username, street_address, latitude, longitude)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (name) DO NOTHING`,
        [username, organizationUsername, address.trim(), latitude, longitude]
    );

    // Puts the center's login in the "DonationCenter" group, so the center
    // dashboard endpoints (which use requireGroup) let it in.
    // USER_POOL_ID is set for this Lambda in lib/backend-stack.ts.
    await cognito.send(
        new AdminAddUserToGroupCommand({
            UserPoolId: process.env.USER_POOL_ID,
            Username: username,
            GroupName: 'DonationCenter',
        })
    );

    // Tells the frontend that registration was successful, plus a warning
    // if the address couldn't be found on the map
    return ok({
        message: 'Donation center registered successfully',
        latitude,
        longitude,
        warning: location ? undefined : "Couldn't find that address on the map, so the center won't show on the map",
    });
};