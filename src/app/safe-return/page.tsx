import type { Metadata } from "next";
import { SafeReturnTimer } from "@/components/safe-return/safe-return-timer";

export const metadata: Metadata = {
  title: "Safe-Return Timer — Shore Dive",
  description: "An on-device countdown with a local alarm on expiry — alerts only this device.",
};

export default function SafeReturnPage() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-depth-0">
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-5 py-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-black dark:text-zinc-50">
            Safe-Return Timer
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            An alarm on this phone if you don&apos;t check in.
          </p>
        </div>
        <SafeReturnTimer />
      </main>
    </div>
  );
}
