"use client";

/**
 * The dive log: full voice or typed entry, the quick conditions card, and what
 * is saved on this device. No site is assumed; the diver names it in the form.
 */

import { usePostDivePromptTrigger } from "@/hooks/use-post-dive-prompt-trigger";
import { PostDivePrompt, usePostDiveConditionLogs } from "@/components/post-dive-prompt";
import { useVoiceLogFlow } from "@/hooks/use-voice-log-flow";
import {
  DiveLogBackupPanel,
  RecentDiveLogs,
  VoiceLogFlowView,
  VoiceLoggingSettingsPanel,
} from "@/components/voice-logging";

export default function PostDivePage() {
  const trigger = usePostDivePromptTrigger({ safeReturnStatus: "idle" });
  const logs = usePostDiveConditionLogs();

  // The page owns the voice-logging flow so the settings panel's "Log a dive
  // now" opens this same form instance instead of a second, disconnected one.
  const voiceFlow = useVoiceLogFlow();

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-depth-0">
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-6 py-8">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-black dark:text-zinc-50">
          Dive log
        </h1>

        <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-depth-border dark:bg-depth-1">
          <VoiceLogFlowView flow={voiceFlow} />
          <button
            type="button"
            onClick={trigger.showManually}
            className="min-h-11 rounded-xl border border-zinc-300 px-4 text-sm font-medium text-zinc-600 hover:bg-zinc-50 dark:border-depth-border dark:text-zinc-300 dark:hover:bg-depth-2"
          >
            Just log conditions
          </button>
        </section>

        {trigger.visible && (
          <PostDivePrompt source="manual" onDismiss={trigger.dismiss} onLogged={trigger.markLogged} />
        )}

        <RecentDiveLogs />

        <DiveLogBackupPanel />

        <VoiceLoggingSettingsPanel />

        <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-depth-border dark:bg-depth-1">
          <h2 className="text-sm font-semibold text-black dark:text-zinc-50">
            Conditions logged (this device only)
          </h2>
          {logs.length === 0 ? (
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">No logs saved yet.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {logs.map((log) => (
                <li
                  key={log.id}
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs text-zinc-600 dark:border-depth-border dark:text-zinc-400"
                >
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    {new Date(log.loggedAt).toLocaleString()}
                  </span>{" "}
                  · visibility: {log.visibility ?? "—"} · current: {log.current ?? "—"} · marine life:{" "}
                  {log.sawNotableMarineLife === null ? "—" : log.sawNotableMarineLife ? "yes" : "no"} · source:{" "}
                  {log.source}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
