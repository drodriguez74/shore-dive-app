"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/error-message";
import { logger } from "@/lib/site-header/logger";
import { SignOutButton } from "./sign-out-button";

/**
 * Global site header. Auth is read in the browser so that pages needed without
 * signal can be prerendered and precached, with no account data in their HTML.
 * It only shows who is signed in; it protects nothing.
 */
export function SiteHeader() {
  // undefined until the session is known, so neither state flashes.
  const [userEmail, setUserEmail] = useState<string | null>();

  useEffect(() => {
    try {
      // Reads the stored session and fires once on subscribe, then on every change.
      const { data } = createClient().auth.onAuthStateChange((_event, session) => {
        setUserEmail(session?.user.email ?? null);
      });
      return () => data.subscription.unsubscribe();
    } catch (error) {
      // Missing Supabase env vars: render as signed out.
      logger.warn("auth-check-failed", { error: errorMessage(error) });
      queueMicrotask(() => setUserEmail(null));
    }
  }, []);

  return (
    <header className="border-b border-zinc-200 bg-white dark:border-depth-border dark:bg-depth-1">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-3">
        <Link href="/" className="font-display text-base font-semibold tracking-tight text-black dark:text-zinc-50">
          Shore Dive
        </Link>

        <nav className="flex items-center gap-4">
          <Link
            href="/safe-return"
            className="hidden text-sm font-medium text-zinc-600 hover:text-zinc-900 sm:inline dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            Safe-Return
          </Link>

          {userEmail ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-zinc-500 dark:text-zinc-400 sm:inline">{userEmail}</span>
              <SignOutButton />
            </div>
          ) : userEmail === null ? (
            <Link
              href="/login"
              className="inline-flex min-h-[36px] items-center rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
            >
              Sign in
            </Link>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
