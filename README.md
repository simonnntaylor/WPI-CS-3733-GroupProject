# Donazion

One box at a time. Donors pack boxes of items for donation centers, donation
centers manage their wish lists and inventory, and the organization manages
categories and donation centers. WPI CS 3733 group project.

## Links

- **Website:** http://donazion-480637774240-us-east-1-an.s3-website-us-east-1.amazonaws.com/
  (use **http://**, the S3 website doesn't support https)
- **Backend API:** https://2nyxjl9xu4.execute-api.us-east-1.amazonaws.com/prod/

Every page can be reached from the navigation bar at the top of the site:
Donate (`/donate/`, no login), Log in (`/login/`), Register Donation Center
(`/register/`), and the dashboards (`/organization/`, `/center/`).

## Good to know

- The site uses browser pop-ups for confirmation codes and "are you sure?"
  questions, so don't block pop-ups.
- Registering a donation center emails a confirmation code to the email you
  enter. The GPS location is looked up from the address (US Census geocoder).
- Upload Category Items: click **Download CSV template** under a category,
  fill in one `Item Name, Low Price, High Price` per row, then **Upload CSV**.
- A category can't be removed while a center has it in its inventory. Use
  **Manage** on that center (organization dashboard) to remove those items first.

## Project layout

| Folder | What's in it |
|---|---|
| `frontend/` | Next.js (React) site, exported as static files to S3 |
| `backend/lambda/` | One AWS Lambda per API endpoint (`organization/`, `donationCenter/`, `donor/`) |
| `backend/db/schema.sql` | Database tables (Aurora DSQL), run on every deploy |
| `backend/lib/backend-stack.ts` | AWS CDK stack: API Gateway, Lambdas, database, Cognito login |

## Running it

- **Frontend:** `cd frontend`, `npm install`, copy `.env.example` to `.env`
  (and add `NEXT_PUBLIC_API_URL`), then `npm run dev` and open http://localhost:3000.
  Merging to `main` deploys the site to S3 automatically (GitHub Actions).
- **Backend:** `cd backend`, `npm install`, then `npx cdk deploy`. This is
  **not** automatic: run it after changing anything in `backend/`.

## Team

| Student | Git names used in commits |
|---|---|
| Simon Taylor | Simon Taylor |
| Luke Maxwell | Luke Maxwell |
| Sam Atefi | Sam Atefi, MR-SAA |
| Mikey Yurovchak | MikeyYurovchak, mikeyurovchak |
