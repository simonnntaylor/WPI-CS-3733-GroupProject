"use client";
// The thin navigation bar across the top of EVERY page (it's added once in
// app/layout.tsx). It lets people click around the site without typing URLs.
//
// What it shows depends on who is logged in:
//   - Always:            Donazion (home page) and Donate
//   - Organization:      Dashboard, Change Password, Log out
//   - Donation center:   Dashboard, Log out
//   - Nobody logged in:  Log in, Register Donation Center

import "@/lib/amplify"; // make sure Amplify knows our Cognito settings
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { fetchAuthSession, signOut } from "aws-amplify/auth";

// Style for every link/button in the bar.
const navLink = "px-3 py-1 rounded-full bg-SECONDARY/90 text-NAVY text-sm font-semibold hover:bg-white transition";

export default function SiteNav() {
  const router = useRouter();
  // The page we're on. When it changes (e.g. right after logging in), we
  // check who is logged in again.
  const pathname = usePathname();

  // Who is logged in: "Organization", "DonationCenter", "other" (logged in
  // but in neither group yet), or "" for nobody.
  const [role, setRole] = useState("");

  useEffect(() => {
    // The login token lists the Cognito groups the user is in. No token
    // means nobody is logged in.
    fetchAuthSession()
      .then((session) => {
        const idToken = session.tokens?.idToken;
        if (!idToken) {
          setRole("");
          return;
        }
        const groups = (idToken.payload["cognito:groups"] as string[] | undefined) ?? [];
        if (groups.includes("Organization")) setRole("Organization");
        else if (groups.includes("DonationCenter")) setRole("DonationCenter");
        else setRole("other");
      })
      .catch(() => setRole(""));
  }, [pathname]);

  // Log out, then go to the home page.
  async function logout() {
    await signOut();
    setRole("");
    router.push("/");
  }

  return (
    <nav className="fixed top-0 left-0 right-0 z-[1100] h-10 px-6 flex items-center justify-between font-sf">
      <div className="flex items-center gap-2">
        <Link href="/" className={navLink}>
          Donazion
        </Link>
        <Link href="/donate" className={navLink}>
          Donate
        </Link>
      </div>

      <div className="flex items-center gap-2">
        {role === "Organization" && (
          <>
            <Link href="/organization" className={navLink}>
              Dashboard
            </Link>
            <Link href="/change-password" className={navLink}>
              Change Password
            </Link>
          </>
        )}
        {role === "DonationCenter" && (
          <Link href="/center" className={navLink}>
            Dashboard
          </Link>
        )}
        {role === "" && (
          <>
            <Link href="/login" className={navLink}>
              Log in
            </Link>
            <Link href="/register" className={navLink}>
              Register Donation Center
            </Link>
          </>
        )}
        {role !== "" && (
          <button type="button" onClick={logout} className={navLink}>
            Log out
          </button>
        )}
      </div>
    </nav>
  );
}
