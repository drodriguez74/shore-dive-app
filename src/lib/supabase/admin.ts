import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * SERVER-ONLY. Do not import this from a client component (`"use client"`)
 * or anything reachable from one — it reads `SUPABASE_SERVICE_ROLE_KEY`, a
 * secret that bypasses Row-Level Security entirely and must never ship to
 * the browser.
 *
 * Used for writes that no RLS policy allows users to make, such as camera-source
 * review. It bypasses RLS unconditionally, so every caller that acts for a user
 * must do its own authorization check first (see `isModerator()`).
 *
 * Not instantiated at module scope, so importing it never breaks a build that
 * has no env vars.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    // Defense in depth: this should be unreachable (the service-role key
    // is never exposed to the client bundle, so nothing here would work
    // in the browser anyway), but fail loudly rather than silently if a
    // future refactor ever accidentally pulls this into client code.
    throw new Error(
      "createAdminClient() must never run in the browser — it uses the Supabase service-role key, " +
        "which bypasses Row-Level Security.",
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Copy .env.local.example to " +
        ".env.local and fill in your Supabase project's service-role key (Project Settings > API). ",
    );
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      // A service-role client is not a user session — never persist or
      // refresh a token for it.
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
