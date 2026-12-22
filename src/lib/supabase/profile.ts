import { createClient } from "./server";
import { logger } from "./logger";

/**
 * Ensures a `profiles` row exists for a newly (or returning) authenticated
 * user — the "populated on first sign-in" half of P0-A.6.
 *
 * Best-effort: the call site in `src/app/auth/callback/route.ts` swallows
 * errors so a profile failure never blocks sign-in.
 */
export async function ensureProfile(userId: string): Promise<void> {
  const supabase = await createClient();

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: userId }, { onConflict: "id", ignoreDuplicates: true });

  if (error) {
    // Logged, not thrown: a profiles-table failure must never block sign-in.
    logger.error("profile.upsert_failed", {
      userId,
      message: error.message,
      code: error.code,
    });
  }
}
