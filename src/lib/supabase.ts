import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isConfigured = Boolean(url && key);

let client: SupabaseClient | undefined;

/** Browser only. Uses the publishable key; row level security does the protecting. */
export function supabase(): SupabaseClient {
  if (!url || !key) throw new Error("Supabase is not configured.");
  client ??= createClient(url, key, { auth: { flowType: "pkce" } });
  return client;
}
