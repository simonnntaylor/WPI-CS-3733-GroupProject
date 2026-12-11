// Home page: the first page people see. It sends each kind of user to the
// right place:
//   - Donors don't need an account, so they go straight to the donor page.
//   - The Organization and Donation Centers log in.
//   - New Donation Centers register.
// (The bar at the top, from components/SiteNav.tsx, also has these links.)

import Link from "next/link";
import AuthCard, { buttonStyle } from "@/components/AuthCard";

export default function Home() {
  return (
    <AuthCard title="Welcome to Donazion!">
      {/* Donors */}
      <section className="flex flex-col gap-2 text-center">
        <p className="text-lg">Have items to give? No account needed.</p>
        <Link href="/donate" className={`${buttonStyle} flex items-center justify-center`}>
          Donate
        </Link>
      </section>

      {/* Organization and Donation Centers */}
      <section className="flex flex-col gap-2 text-center">
        <p className="text-lg">Organization or Donation Center?</p>
        <Link href="/login" className={`${buttonStyle} flex items-center justify-center`}>
          Log in
        </Link>
      </section>

      {/* New Donation Centers */}
      <section className="flex flex-col gap-2 text-center">
        <p className="text-lg">Want your Donation Center to join?</p>
        <Link href="/register" className={`${buttonStyle} flex items-center justify-center`}>
          Register Donation Center
        </Link>
      </section>
    </AuthCard>
  );
}
