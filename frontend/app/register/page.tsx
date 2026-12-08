"use client";
import { useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { signUp, confirmSignUp, signIn } from "aws-amplify/auth";
import { apiPost } from "@/lib/api";
import "@/lib/amplify";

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
      await apiPost("donationCenter/register", { address });
      router.push("/center");
    } catch (err) {
      setError((err as Error).message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex flex-col bg-zinc-600 items-center justify-center w-full max-w-2xl max-h-120 flex-1 px-20 text-center rounded-xl">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label
            htmlFor="username"
            className="text-zinc-900 dark:text-zinc-100 hover:animate-bounce font-bold"
          >
            Username:
          </label>
          <input
            type="text"
            id="username"
            name="username"
            className="text-zinc-900 dark:text-zinc-100 bg-zinc-200 dark:bg-zinc-800 border border-zinc-400 dark:border-zinc-600 rounded px-2 py-1"
          />
          <label
            htmlFor="password"
            className="text-zinc-900 dark:text-zinc-100 hover:animate-bounce font-bold"
          >
            Password:
          </label>
          <input
            type="password"
            id="password"
            name="password"
            className="text-zinc-900 dark:text-zinc-100 bg-zinc-200 dark:bg-zinc-800 border border-zinc-400 dark:border-zinc-600 rounded px-2 py-1"
          />
          <label
            htmlFor="email"
            className="text-zinc-900 dark:text-zinc-100 hover:animate-bounce font-bold"
          >
            Email:
          </label>
          <input
            type="email"
            id="email"
            name="email"
            className="text-zinc-900 dark:text-zinc-100 bg-zinc-200 dark:bg-zinc-800 border border-zinc-400 dark:border-zinc-600 rounded px-2 py-1"
          />
          <label
            htmlFor="address"
            className="text-zinc-900 dark:text-zinc-100 hover:animate-bounce font-bold"
          >
            Address:
          </label>
          <input
            type="text"
            id="address"
            name="address"
            className="text-zinc-900 dark:text-zinc-100 bg-zinc-200 dark:bg-zinc-800 border border-zinc-400 dark:border-zinc-600 rounded px-2 py-1"
          />

          {error && <p className="text-red-300 text-sm font-semibold">{error}</p>}

          <input
            type="submit"
            disabled={submitting}
            value={submitting ? "Registering..." : "Submit"}
            className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 cursor-pointer disabled:opacity-50"
          />
        </form>
      </main>
    </div>
  );
}
