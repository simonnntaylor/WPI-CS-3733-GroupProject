"use client";
// Register DonationCenter page. A new donation center:
//   1. signs up in Cognito (username, password, email),
//   2. types the confirmation code emailed to it,
//   3. is logged in and saved to our database with its address
//      (the backend looks up the GPS location and adds it to the
//      DonationCenter group), then goes to its dashboard.
import { useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { signUp, confirmSignUp, signIn, fetchAuthSession } from "aws-amplify/auth";
import { apiPost } from "@/lib/api";
import "@/lib/amplify";
import Link from "next/link";
import AuthCard, { labelStyle, inputStyle, buttonStyle } from "@/components/AuthCard";

interface SignUpFormElements extends HTMLFormControlsCollection {
  username: HTMLInputElement;
  email: HTMLInputElement;
  password: HTMLInputElement;
  address: HTMLInputElement;
}

interface SignUpForm extends HTMLFormElement {
  readonly elements: SignUpFormElements;
}

export default function App() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<SignUpForm>) {
    event.preventDefault();
    const form = event.currentTarget;
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    const email = form.elements.email.value.trim();
    const address = form.elements.address.value.trim();

    if (!username || !password || !email || !address) {
      setError("All fields are required.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await signUp({
        username,
        password,
        options: {
          userAttributes: {
            email,
            "custom:accountType": "DonationCenter",
          },
        },
      });

      const code = prompt("Enter confirmation code:");
      if (!code) {
        setError("Confirmation cancelled. Check your email for the code and confirm before signing in.");
        return;
      }

      await confirmSignUp({
        username,
        confirmationCode: code.trim(),
      });

      await signIn({ username, password });

      // Register DonationCenter: saves the center (and its GPS location,
      // looked up from the address) and puts it in the DonationCenter group.
      const res = await apiPost<{ warning?: string }>("donationCenter/register", { address });

      // The login token was made BEFORE the center joined the group, so get
      // a fresh one. Otherwise the dashboard would say "not a donation center".
      await fetchAuthSession({ forceRefresh: true });

      // e.g. the address couldn't be found on the map
      if (res.warning) alert(res.warning);
      router.push("/center");
    } catch (err) {
      setError((err as Error).message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Register Donation Center">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {/* The username is also the donation center's name */}
        <label htmlFor="username" className={labelStyle}>
          Donation Center Name (username):
        </label>
        <input type="text" id="username" name="username" className={inputStyle} />
        <label htmlFor="password" className={labelStyle}>
          Password:
        </label>
        <input type="password" id="password" name="password" className={inputStyle} />
        <label htmlFor="email" className={labelStyle}>
          Email (we send a confirmation code here):
        </label>
        <input type="email" id="email" name="email" className={inputStyle} />
        {/* The GPS location for the map is looked up from this address */}
        <label htmlFor="address" className={labelStyle}>
          Street Address:
        </label>
        <input
          type="text"
          id="address"
          name="address"
          placeholder="100 Institute Road, Worcester, MA"
          className={inputStyle}
        />

        {error && <p className="text-red-700 font-semibold">{error}</p>}

        <input
          type="submit"
          disabled={submitting}
          value={submitting ? "Registering..." : "Register"}
          className={`${buttonStyle} mt-2`}
        />
      </form>
      {/* Already registered centers log in instead */}
      <p className="text-center">
        Already registered?{" "}
        <Link href="/login" className="font-semibold underline">
          Log in here
        </Link>
      </p>
    </AuthCard>
  );
}
