import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { hasSupabaseSessionCookie } from "@/lib/supabase/session-cookie";
import { DiveSiteExplorer } from "@/components/dive-site-explorer";
import { WelcomeGate } from "@/components/onboarding/welcome-gate";
import { PwaInstallNudge } from "@/components/pwa-install-nudge";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { errorMessage } from "@/lib/error-message";
import { listSitesWithHazardFlag, listLdsStatusMarkers } from "@/lib/sites/queries";
import { logger } from "@/lib/sites/logger";

// Task 11.5: this page now does a real Supabase read (via listSitesWithHazardFlag,
// which itself checks auth/env state and never throws — see its own header
// comment). force-dynamic so a newly-added site shows up without a stale
// build-time cache, matching src/app/moderation/camera-sources/page.tsx's
// convention for the same reason.
export const dynamic = "force-dynamic";

/**
 * Whether this visitor is signed in — used only to decide whether the
 * nearby-sites panel should explain that signing in unlocks the
 * OpenStreetMap search (`T21.13` gated that path behind auth, which
 * otherwise leaves an anonymous diver at a silent dead end: "no dive sites
 * near you" with no hint that more are findable). Never gates *reading*
 * anything — site data is public by design.
 *
 * Fails toward "signed out" if the check throws: the only consequence is
 * showing a sign-in hint to someone who may already be signed in, which is
 * mildly redundant rather than misleading or blocking.
 */
async function isSignedIn(): Promise<boolean> {
  try {
    if (!hasSupabaseSessionCookie((await cookies()).getAll())) return false;
    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user !== null;
  } catch (error) {
    logger.warn("home.auth_check_failed", { error: errorMessage(error) });
    return false;
  }
}

export default async function Home() {
  const signedIn = await isSignedIn();

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-depth-0">
      {/* Additive overlay — server always renders the real homepage below
          unchanged; this decides, client-side only, whether a first-time
          signed-out visitor should also see the Welcome pitch on top. See
          welcome-gate.tsx's own header for the full hydration-safety
          reasoning. */}
      <WelcomeGate isSignedIn={signedIn} />
      {/* Exactly the space between the header and the phone tab bar. */}
      <main className="flex h-[calc(100dvh-3.8125rem-4rem-env(safe-area-inset-bottom))] min-h-[30rem] w-full flex-col sm:h-[calc(100dvh-3.8125rem)]">
        <h1 className="sr-only">Shore Dive: dive sites</h1>
        {/* The catalogue read is the slow part of this page, so it streams in. */}
        <Suspense fallback={<ExplorerSkeleton />}>
          <ExplorerSection signedIn={signedIn} />
        </Suspense>
      </main>
    </div>
  );
}

/**
 * Server-fetches the full site list (the explorer's fallback before a
 * location resolves, for the "All" radius, and if nearby search fails) and
 * fill-station markers, then hands both to the client explorer.
 */
async function ExplorerSection({ signedIn }: { signedIn: boolean }) {
  const [{ sites, error: sitesError }, { markers: ldsMarkers, error: ldsError }] = await Promise.all([
    listSitesWithHazardFlag(),
    listLdsStatusMarkers(),
  ]);

  return (
    <DiveSiteExplorer
      sites={sites}
      ldsMarkers={ldsMarkers}
      isSignedIn={signedIn}
      sitesLoadFailed={Boolean(sitesError)}
      footer={
        <>
          {/* Raw error text stays in the server log (queries.ts logs it), not in diver-facing copy. */}
          {sitesError && (
            <p role="alert" className="text-xs text-amber-700 dark:text-amber-400">
              Couldn&apos;t reach the dive-site database, so the map and list are empty for now. That&apos;s a
              problem on our side, not a sign there are no sites near you — try again shortly.
            </p>
          )}
          {ldsError && (
            <p role="alert" className="text-xs text-amber-700 dark:text-amber-400">
              Couldn&apos;t load fill-station status either — those pins will be missing until the database is
              reachable again.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-2 text-sm">
            <Link href="/fill-stations" className="font-medium text-sky-700 hover:underline dark:text-sky-400">
              Fill stations &amp; gear
            </Link>
            {signedIn && (
              <Link href="/dive-plans" className="font-medium text-sky-700 hover:underline dark:text-sky-400">
                My dive plans
              </Link>
            )}
            <PwaInstallNudge />
          </div>
        </>
      }
    />
  );
}

function ExplorerSkeleton() {
  return (
    <div role="status" aria-live="polite" className="flex flex-1 animate-pulse items-end bg-zinc-200 p-4 dark:bg-depth-2">
      <p className="text-xs text-zinc-500 dark:text-zinc-400">Loading dive sites…</p>
    </div>
  );
}
