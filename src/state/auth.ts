"use client";

import Dexie from "dexie";
import { useEffect } from "react";
import { databaseName } from "@/lib/db/local";
import { isConfigured, supabase } from "@/lib/supabase";
import { createStore } from "./store";

export interface Account {
  id: string;
  email: string;
}

interface AuthState {
  status: "loading" | "unconfigured" | "signed-out" | "signed-in" | "new-password";
  account: Account | null;
  /** False when we know who this is but have no valid session; null while still checking. */
  hasSession: boolean | null;
}

/**
 * Remembers who last signed in on this device, so the app opens offline even when the
 * access token has expired. It grants no access: the server still requires a session.
 */
const KEY = "stillroom:account";

const store = createStore<AuthState>({ status: "loading", account: null, hasSession: false });
export const useAuth = store.use;

function remembered(): Account | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return typeof value?.id === "string" && typeof value?.email === "string" ? value : null;
  } catch {
    return null;
  }
}

export function useKeepAuth(): void {
  useEffect(() => {
    if (!isConfigured) {
      store.set({ status: "unconfigured", account: null, hasSession: false });
      return;
    }
    const known = remembered();
    if (known) store.set({ status: "signed-in", account: known, hasSession: null });

    const { data } = supabase().auth.onAuthStateChange((event, session) => {
      if (session) {
        const account = { id: session.user.id, email: session.user.email ?? "" };
        localStorage.setItem(KEY, JSON.stringify(account));
        const choosing = event === "PASSWORD_RECOVERY" || store.get().status === "new-password";
        store.set({ status: choosing ? "new-password" : "signed-in", account, hasSession: true });
      } else {
        // Offline or expired: keep the room open if we know whose it is.
        const account = remembered();
        store.set({ status: account ? "signed-in" : "signed-out", account, hasSession: false });
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase().auth.signInWithPassword({ email, password });
  if (error) throw friendly(error);
}

/** Resolves to true when the user must confirm their email before signing in. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await supabase().auth.signUp({
    email, password, options: { emailRedirectTo: window.location.origin },
  });
  if (error) throw friendly(error);
  return !data.session;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
  if (error) throw friendly(error);
}

export async function chooseNewPassword(password: string): Promise<void> {
  const { error } = await supabase().auth.updateUser({ password });
  if (error) throw friendly(error);
  store.set({ ...store.get(), status: "signed-in" });
}

/** Signs out here and removes this account's data from the device. */
export async function signOut(closeDb: () => void): Promise<void> {
  const { account } = store.get();
  localStorage.removeItem(KEY);
  await supabase().auth.signOut({ scope: "local" });
  store.set({ status: "signed-out", account: null, hasSession: false });
  closeDb();
  if (account) await Dexie.delete(databaseName(account.id));
}

function friendly(error: { code?: string; message: string; status?: number }): Error {
  const messages: Record<string, string> = {
    invalid_credentials: "That email and password don't match.",
    email_not_confirmed: "Confirm your email first. Check your inbox for the link.",
    user_already_exists: "There's already an account with that email. Try signing in.",
    weak_password: "That password is too easy to guess. Try a longer one.",
    same_password: "Choose a password you haven't used here before.",
    over_email_send_rate_limit: "Too many emails were sent. Wait a few minutes and try again.",
    over_request_rate_limit: "Too many attempts. Wait a minute and try again.",
  };
  if (error.code && messages[error.code]) return new Error(messages[error.code]);
  if (!navigator.onLine || !error.status) return new Error("Can't reach the server. Check your connection and try again.");
  return new Error(error.message);
}
