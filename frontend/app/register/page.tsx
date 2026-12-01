"use client";
import type { SubmitEvent } from "react"
import { Amplify } from "aws-amplify"
import { signUp, confirmSignUp, signIn } from "aws-amplify/auth"
import { apiPost } from "@/lib/api";
import "@/lib/amplify";

//This like initates the variables for the HTML to take inputs
interface SignUpFormElements extends HTMLFormControlsCollection {
  username: HTMLInputElement
  email: HTMLInputElement
  password: HTMLInputElement
  address: HTMLInputElement;
}

// Extends the standard HTML form interface to provide type-safe
// access to the individual signup form elements.
interface SignUpForm extends HTMLFormElement {
  readonly elements: SignUpFormElements
}


export default function App() {
  // Handles the donation center registration process
  async function handleSubmit(event: SubmitEvent<SignUpForm>) {
    // Prevents the browser's default form submission and page reload
    event.preventDefault()
    const form = event.currentTarget
    // ... validate inputs
  
    // Logs the current Cognito configuration for debugging purposes.
  console.log(Amplify.getConfig().Auth?.Cognito);
    // Creates a new user account in the AWS Cognito user pool
    await signUp({
      username: form.elements.username.value,
      password: form.elements.password.value,
      options: {
        userAttributes: {
            email: form.elements.email.value,
            "custom:accountType": "DonationCenter",
        },
      },
    })

    //AWS Requires a confirmation code, so this just grabs that
    const code = prompt("Enter confirmation code:");

    //TS requires this or else it yells at me
    if (code === null) return;

    //Validates the users confirmation code with AWS
    await confirmSignUp({
      username: form.elements.username.value,
      confirmationCode: code,
    });
    
    // Automatically authenticates the user after successful  account verification, eliminating a separate login step.
    await signIn({
    username: form.elements.username.value,
    password: form.elements.password.value
    });

    // Sends a POST request to the backend API to register
    await apiPost("donationCenter/register", {
        address: form.elements.address.value
    });
  }


    return (    // Automatically authenticates the user after successful
    // account verification, eliminating a separate login step.
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex flex-col bg-zinc-600 items-center justify-center w-full max-w-2xl max-h-120 flex-1 px-20 text-center rounded-xl">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label
            htmlFor="Username"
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
            htmlFor="Email"
            className="text-zinc-900 dark:text-zinc-100 hover:animate-bounce font-bold"
          >
            Email:
          </label>
          <input
            type="text"
            id="email"
            name="email"
            className="text-zinc-900 dark:text-zinc-100 bg-zinc-200 dark:bg-zinc-800 border border-zinc-400 dark:border-zinc-600 rounded px-2 py-1"
          />
        <label
            htmlFor="Address"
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


          <input
            type="submit"
            className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 cursor-pointer"
          />
        </form>
      </main>
    </div>
  );
}

//   return (
//     <form onSubmit={handleSubmit}>
//       <label htmlFor="email">Email:</label>
//       <input type="text" id="email" name="email" />
//       <label htmlFor="username">Username:</label>
//       <input type="text" id="username" name="username" />
//       <label htmlFor="password">Password:</label>
//       <input type="password" id="password" name="password" />
//       <input type="submit" />
//     </form>
//   )
// }