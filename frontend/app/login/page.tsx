"use client";
// Log in page for the Organization and Donation Centers (donors don't log in).
// After logging in, it sends you to your own dashboard:
//   Organization -> /organization,  Donation Center -> /center
// tells the bundler that the module and everything imported into it should be
// sent to and run in the user's browser
import "../../lib/amplify";
import "../../lib/auth";
import { useEffect, type SubmitEvent } from "react";
import Link from "next/link";
import {
  signIn,
  confirmSignIn,
  getCurrentUser,
  fetchAuthSession,
} from "aws-amplify/auth";
import { SignInForm } from "../../lib/auth";
import { useRouter } from "next/navigation";
import AuthCard, { labelStyle, inputStyle, buttonStyle } from "@/components/AuthCard";

// AWS requires a new passwrod when you first sign in. How I delt with it was
// found here: https://docs.amplify.aws/react/frontend/auth/multi-step-sign-in/?
export default function Login() {
  const router = useRouter();

  // Sends the logged-in user to their dashboard. The login token lists the
  // Cognito groups they're in, which says if they're the Organization or a
  // Donation Center.
  async function goToDashboard() {
    const session = await fetchAuthSession();
    const groups = (session.tokens?.idToken?.payload["cognito:groups"] as string[] | undefined) ?? [];
    if (groups.includes("Organization")) {
      router.push("/organization");
    } else if (groups.includes("DonationCenter")) {
      router.push("/center");
    } else {
      router.push("/");
    }
  }

  // If someone is already logged in, skip this page.
  useEffect(() => {
    async function fetchCurrentUser() {
      try {
        const user = await getCurrentUser();
        if (user) {
          goToDashboard();
        }
      } catch {
        // expecting user to be logged out
      }
    }

    fetchCurrentUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(event: SubmitEvent<SignInForm>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const result = await signIn({
        username: form.elements.username.value,
        password: form.elements.password.value,
      });

      if (
        result.nextStep.signInStep ===
        "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED"
      ) {
        const newPassword = prompt("Enter a new permanent password:");
        if (!newPassword) return;

        const confirmResult = await confirmSignIn({
          challengeResponse: newPassword,
        });
        if (confirmResult.isSignedIn || confirmResult.nextStep.signInStep === "DONE") {
          await goToDashboard();
        }
      } else if (result.isSignedIn || result.nextStep.signInStep === "DONE") {
        await goToDashboard();
      }
    } catch (error) {
      const err = error as Error;
      if (err.name === "UserNotFoundException") {
        alert("User not found. Please check your username.");
      } else if (err.name === "NotAuthorizedException") {
        alert("Incorrect password. Please try again.");
      } else {
        alert(err.message || "Error signing in.");
      }
    }
  }

  return (
    <AuthCard title="Log in">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label htmlFor="username" className={labelStyle}>
          Username:
        </label>
        <input type="text" id="username" name="username" className={inputStyle} />
        <label htmlFor="password" className={labelStyle}>
          Password:
        </label>
        <input type="password" id="password" name="password" className={inputStyle} />
        <input type="submit" value="Log in" className={`${buttonStyle} mt-2`} />
      </form>
      {/* New donation centers don't have a login yet */}
      <p className="text-center">
        New Donation Center?{" "}
        <Link href="/register" className="font-semibold underline">
          Register here
        </Link>
      </p>
    </AuthCard>
  );
}
