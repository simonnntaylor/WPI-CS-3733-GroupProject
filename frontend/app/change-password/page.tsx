"use client";
// Change Password page (Change Password use case, for the Organization).
//tells the bundler that the module and everything imported into it should be sent to and run in the user's browser
import "@/lib/amplify";
import "@/lib/auth";
import type { SubmitEvent } from "react";
import React, { useEffect } from "react";
import Link from "next/link";
import {
  updatePassword,
  GetCurrentUserOutput,
  getCurrentUser,
} from "aws-amplify/auth";
import { ChangePasswordForm } from "@/lib/auth";
import AuthCard, { labelStyle, inputStyle, buttonStyle } from "@/components/AuthCard";

export default function ChangePassword() {
  const [currentUser, setCurrentUser] = React.useState<GetCurrentUserOutput | null>(null);

  const [changedPassword, setChangedPassword] = React.useState(false);

  async function handleSubmit(event: SubmitEvent<ChangePasswordForm>) {
    event.preventDefault();
    const form = event.currentTarget;

    await updatePassword({
      oldPassword: form.elements.oldPassword.value,
      newPassword: form.elements.newPassword.value,
    })
      .then(() => {
        alert("Password changed successfully!");
        form.reset();
        setChangedPassword(true);
      })
      .catch((error) => {
        console.error("Error changing password:", error);
        alert("Error changing password: " + error.message);
        setChangedPassword(false)
      });
  }

  useEffect(() => {
    async function fetchCurrentUser() {
      try {
        const user = await getCurrentUser();
        setCurrentUser(user);
      } catch (error) {
        console.error("Error fetching current user:", error);
      }
    }

    fetchCurrentUser();
  }, []);

  return (
    <AuthCard title="Change Password">
      {currentUser ? (
        <p className="text-center">Currently logged in as: {currentUser.username}</p>
      ) : (
        // Nobody is logged in, so there's no password to change
        <p className="text-center">
          Not logged in.{" "}
          <Link href="/login" className="font-semibold underline">
            Go to Login Page
          </Link>
        </p>
      )}
      {currentUser && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <label htmlFor="oldPassword" className={labelStyle}>
            Old Password
          </label>
          <input type="password" name="oldPassword" id="oldPassword" className={inputStyle} />
          <label htmlFor="newPassword" className={labelStyle}>
            New Password
          </label>
          <input type="password" name="newPassword" id="newPassword" className={inputStyle} />
          <input type="submit" value="Change Password" className={`${buttonStyle} mt-2`} />
        </form>
      )}
      {changedPassword && (
        <p className="text-center text-green-800 font-semibold">Password changed successfully!</p>
      )}
      {/* Way back to the dashboard (Change Password is for the Organization) */}
      {currentUser && (
        <Link href="/organization" className="text-center font-semibold underline">
          Back to Dashboard
        </Link>
      )}
    </AuthCard>
  );
}
