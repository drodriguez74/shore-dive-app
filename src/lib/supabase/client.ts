import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client for Client Components.
 *
 * Deliberately NOT instantiated at module scope: throwing at import time would
 * crash `npm run build` wherever env vars are absent (CI builds without them),
 * so it throws only when this function is actually called.
 */
export function createClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. Copy .env.local.example to .env.local and fill in your Supabase project values.",
    );
  }

  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
