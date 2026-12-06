"use server";

import { redirect } from "next/navigation";
import { endSession, startSession } from "@/lib/auth";
import { checkCredentials } from "@/lib/credentials";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, demoMode } from "@/lib/demo-accounts";
import { clearFails, recordFail, tooManyFails } from "@/lib/login-limit";

export type LoginState = { error?: string; email?: string };

async function logIn(email: string, password: string, limited = true): Promise<LoginState> {
  const key = email.trim().toLowerCase();
  if (limited && (await tooManyFails(key))) return { error: "Too many tries. Wait 10 minutes, then try again." };
  const id = await checkCredentials(email, password);
  if (id === null) {
    if (limited) await recordFail(key);
    return { error: "Wrong email or password." };
  }
  if (limited) await clearFails(key);
  await startSession(id);
  redirect("/");
}

export async function signInAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  // public: nobody is signed in yet
  // React clears the form after each submit, so hand the email back to keep it filled in.
  const email = String(formData.get("email") ?? "");
  return { ...(await logIn(email, String(formData.get("password") ?? ""))), email };
}

export async function demoLoginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  // public: nobody is signed in yet; only the five listed accounts, using the shared demo password
  if (!demoMode()) return { error: "Demo logins are switched off." };
  const account = DEMO_ACCOUNTS.find((a) => a.role === formData.get("role"));
  if (!account) return { error: "Unknown demo account." };
  const res = await logIn(account.email, DEMO_PASSWORD, false); // the password is public here, and the limit must not let anyone lock the demo buttons
  return res.error ? { error: "Demo users are not in the database yet. Run the seed." } : res;
}

export async function signOutAction() {
  // public: signing out needs no permission
  await endSession();
  redirect("/login");
}
