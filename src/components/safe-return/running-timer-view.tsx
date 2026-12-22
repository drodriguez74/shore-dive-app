"use client";

/** Running-timer view: T15.5's deliberate-confirmation check-in lives here. */

import type { AlertChannel } from "@/lib/safe-return/alert-channel";
import type { UseSafeReturnTimerResult } from "@/hooks/use-safe-return-timer";
import { formatDuration } from "@/lib/safe-return/format";
import { DisclaimerNotice } from "./disclaimer-notice";
import { HoldToConfirmButton } from "./hold-to-confirm-button";
import { StatusPanel } from "./status-panel";

interface RunningTimerViewProps {
  timer: UseSafeReturnTimerResult;
  alertChannel: AlertChannel;
}

export function RunningTimerView({ timer, alertChannel }: RunningTimerViewProps) {
  const dueAt = timer.startedAt === null ? null : timer.startedAt + timer.durationMs;
  const percentLeft = timer.durationMs > 0 ? Math.min(100, (timer.remainingMs / timer.durationMs) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Laid out like a dive computer's face: one large reading, the rest around it. */}
      <div className="rounded-3xl border-4 border-depth-3 bg-black px-5 py-6 text-white">
        <div className="flex items-baseline justify-between gap-3 text-sm text-zinc-400">
          <span className="truncate">{timer.label ? timer.label : "Safe-Return timer running"}</span>
          <span className="shrink-0">time remaining</span>
        </div>
        <p className="font-display py-3 text-center text-7xl font-semibold tabular-nums text-sky-300">
          {formatDuration(timer.remainingMs)}
        </p>
        <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-depth-2">
          <div className="bg-gradient-dive h-full" style={{ width: `${percentLeft}%` }} />
        </div>
        {dueAt !== null && (
          <p className="mt-3 flex justify-between text-sm text-zinc-400">
            <span>Check in by</span>
            <span className="font-display text-xl font-semibold tabular-nums text-white">
              {new Date(dueAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          </p>
        )}
      </div>

      <DisclaimerNotice variant="compact" />

      <HoldToConfirmButton
        label="Hold to check in — I'm safe"
        armedLabel="Press again to confirm you're safe"
        onConfirm={timer.checkIn}
        variant="safe"
      />

      <div>
        <p className="mb-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          What happens if this expires:
        </p>
        <StatusPanel alertChannel={alertChannel} />
      </div>
    </div>
  );
}
