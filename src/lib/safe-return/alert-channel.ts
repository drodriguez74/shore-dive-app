/**
 * Alert-channel abstraction for the Safe-Return timer.
 *
 * v1 (this file) ships exactly one channel: `LocalAlarmChannel`, which alerts
 * only on this device (Notification API + Web Audio alarm tone + Vibration
 * API where supported). Per plan.md's Resolved Decision 1 and THREAT_MODEL.md
 * §0.1/§7, that is a deliberate, disclosed scope limit for v1 — no emergency
 * contacts, no push, no SMS. The `AlertChannel` interface exists so a future
 * `PushAlertChannel` (Web Push to contacts who've installed the app) or
 * `SmsAlertChannel` (once there's budget — see plan.md's funding priority
 * order) can be added later without changing the timer hook's core logic:
 * the hook only ever calls `prime()`, `fire()`, `stop()`, and reads
 * `getStatus()` on whatever channel(s) it's given.
 *
 * Design notes for that future extension:
 * - `fire()` must never throw past its own boundary — a future multi-channel
 *   fan-out (e.g. local alarm + push) should be able to call `fire()` on every
 *   configured channel and have one channel's failure (e.g. denied
 *   notification permission) not block another's (e.g. the audio alarm still
 *   playing). `LocalAlarmChannel` follows this today even as the only channel.
 * - `getStatus()` must reflect real, current capability — never silently
 *   report a channel as available when it isn't. The UI reads this directly
 *   to disclose what will actually happen on expiry (see CLAUDE.md's
 *   "never let a UI imply a guarantee the system can't back").
 * - `prime()` exists because some browser APIs (Web Audio autoplay policy,
 *   Notification permission) require or strongly prefer being invoked from a
 *   user gesture. Callers should call it from the same tap that starts the
 *   timer, not lazily on first `fire()` (which runs on an interval/timeout
 *   callback, not a user gesture, and may be unable to unlock audio then).
 */

import { logger } from "./logger";

export type AlertPermissionState = "granted" | "denied" | "default" | "unsupported";

/** Best-known, current capability of a channel — surfaced directly in the UI. */
export interface AlertChannelStatus {
  channelId: string;
  /** Human-readable description of what this channel does, for UI disclosure. */
  label: string;
  notification: AlertPermissionState;
  audio: "unlocked" | "locked" | "unsupported";
  vibration: "supported" | "unsupported";
  /** What happened to the notification on the latest alert; unset until one fires. */
  notificationResult?: "shown" | "failed";
  /** True when the browser refused the latest vibration request (e.g. no tap since reload). */
  vibrationBlocked?: boolean;
}

export interface AlertFireContext {
  title: string;
  body: string;
  /** Epoch ms the alert was triggered — useful once a channel needs to show "last known good" timing (see THREAT_MODEL.md §0.1's opportunistic-send idea, not built in v1). */
  timestamp: number;
}

export interface AlertChannel {
  readonly id: string;
  readonly label: string;

  /**
   * Prepare the channel: request permissions and/or unlock any audio/media
   * context. Call from a user gesture (e.g. the "Start Timer" tap). Safe to
   * call more than once; must never throw — swallow and log failures so a
   * denied permission doesn't block starting the timer itself.
   */
  prime(): Promise<void>;

  /**
   * Unlock sound from a later user gesture, without prompting for anything —
   * a reload loses the unlock `prime()` got. Must never throw.
   */
  unlock(): Promise<void>;

  /**
   * Fire the alert on timer expiry. Must be resilient: a failure in one
   * underlying mechanism (e.g. Notification blocked) must not prevent the
   * others (e.g. audio, vibration) from still running.
   */
  fire(context: AlertFireContext): Promise<void>;

  /** Stop any in-progress alert started by `fire()` (sound/vibration loop). Does not change permission state. */
  stop(): void;

  /** Current, real capability — never a cached "should work" guess. */
  getStatus(): AlertChannelStatus;
}

const ALARM_STORAGE_TAG = "shore-dive-safe-return";

/**
 * v1's only concrete channel: alerts the person holding this device, on this
 * device, via whatever of {Notification, Web Audio, Vibration} the browser
 * currently supports and has permitted. Never reaches the network.
 */
export class LocalAlarmChannel implements AlertChannel {
  readonly id = "local-alarm";
  readonly label = "This device (sound, vibration, notification)";

  private audioCtx: AudioContext | null = null;
  private alerting = false;
  private notificationResult: AlertChannelStatus["notificationResult"];
  private vibrationBlocked = false;
  private loopTimeoutId: number | null = null;
  private activeOscillators: OscillatorNode[] = [];

  async prime(): Promise<void> {
    await this.primeAudio();
    await this.primeNotifications();
  }

  async unlock(): Promise<void> {
    await this.primeAudio();
  }

  private async primeAudio(): Promise<void> {
    try {
      const AudioContextCtor = getAudioContextConstructor();
      if (!AudioContextCtor) {
        logger.warn("safe-return.audio-unsupported");
        return;
      }
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextCtor();
      }
      if (this.audioCtx.state === "suspended") {
        await this.audioCtx.resume();
      }
      // A near-silent blip fully unlocks the context on some browsers that
      // require an actual sound to have played during the gesture, not just
      // resume() being called.
      this.beep(440, 0.01, 0.0001);
    } catch (err) {
      logger.warn("safe-return.audio-prime-failed", { error: describeError(err) });
    }
  }

  private async primeNotifications(): Promise<void> {
    try {
      if (typeof Notification === "undefined") {
        logger.warn("safe-return.notification-unsupported");
        return;
      }
      if (Notification.permission === "default") {
        await Notification.requestPermission();
      }
    } catch (err) {
      logger.warn("safe-return.notification-prime-failed", { error: describeError(err) });
    }
  }

  async fire(context: AlertFireContext): Promise<void> {
    // A screen that remounts while the alarm is sounding must not stack a second loop.
    if (this.alerting) return;
    this.alerting = true;
    this.notificationResult = undefined;
    this.vibrationBlocked = false;

    // Each mechanism is independently try/caught so one failing (e.g. denied
    // notification permission) never prevents the others from still alerting.
    this.startAudio();
    this.playAlarmPattern(true);
    await this.fireNotification(context);
  }

  // Android Chrome rejects `new Notification()`, so prefer the service worker.
  private async fireNotification(context: AlertFireContext): Promise<void> {
    try {
      if (typeof Notification === "undefined") return;
      if (Notification.permission !== "granted") {
        logger.warn("safe-return.notification-not-permitted", { permission: Notification.permission });
        return;
      }
      const options: NotificationOptions = {
        body: context.body,
        requireInteraction: true,
        tag: ALARM_STORAGE_TAG,
      };
      const registration = await getServiceWorkerRegistration();
      if (!this.alerting) return;
      if (registration) {
        await registration.showNotification(context.title, options);
      } else {
        new Notification(context.title, options);
      }
      this.notificationResult = "shown";
    } catch (err) {
      this.notificationResult = "failed";
      logger.error("safe-return.notification-fire-failed", { error: describeError(err) });
    }
  }

  private fireVibration(logUnsupported: boolean): void {
    try {
      if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
        if (logUnsupported) logger.warn("safe-return.vibration-unsupported");
        return;
      }
      this.vibrationBlocked = navigator.vibrate([400, 200, 400]) === false;
    } catch (err) {
      this.vibrationBlocked = true;
      logger.warn("safe-return.vibration-failed", { error: describeError(err) });
    }
  }

  private startAudio(): void {
    try {
      const AudioContextCtor = getAudioContextConstructor();
      if (!AudioContextCtor) {
        logger.warn("safe-return.audio-unsupported");
        return;
      }
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextCtor();
      }
      if (this.audioCtx.state === "suspended") {
        // Not awaited: without a user gesture, Chrome leaves this promise
        // pending, which would hold up the rest of the alert.
        this.audioCtx.resume().catch(() => undefined);
      }
    } catch (err) {
      logger.error("safe-return.audio-fire-failed", { error: describeError(err) });
    }
  }

  /** Siren and buzz, repeating until `stop()`, so a later unlock is heard. */
  private playAlarmPattern(firstCycle = false): void {
    if (!this.alerting) return;
    this.fireVibration(firstCycle);
    this.beepIfRunning(880);
    this.loopTimeoutId = window.setTimeout(() => {
      this.beepIfRunning(660);
      this.loopTimeoutId = window.setTimeout(() => this.playAlarmPattern(), 700);
    }, 500);
  }

  // Tones queued on a suspended context would all burst out when it resumes.
  private beepIfRunning(frequencyHz: number): void {
    if (this.audioCtx?.state === "running") this.beep(frequencyHz, 0.35, 0.35);
  }

  private beep(frequencyHz: number, durationSec: number, gainValue: number): void {
    if (!this.audioCtx) return;
    try {
      const ctx = this.audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = frequencyHz;
      gain.gain.value = gainValue;
      osc.connect(gain).connect(ctx.destination);
      const now = ctx.currentTime;
      osc.start(now);
      osc.stop(now + durationSec);
      this.activeOscillators.push(osc);
      osc.addEventListener("ended", () => {
        this.activeOscillators = this.activeOscillators.filter((node) => node !== osc);
      });
    } catch (err) {
      logger.warn("safe-return.beep-failed", { error: describeError(err) });
    }
  }

  stop(): void {
    this.alerting = false;
    void closeAlarmNotifications();
    if (this.loopTimeoutId !== null) {
      window.clearTimeout(this.loopTimeoutId);
      this.loopTimeoutId = null;
    }
    for (const osc of this.activeOscillators) {
      try {
        osc.stop();
      } catch {
        // Already stopped/ended — nothing to do.
      }
    }
    this.activeOscillators = [];
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(0);
      }
    } catch (err) {
      logger.warn("safe-return.vibration-stop-failed", { error: describeError(err) });
    }
  }

  getStatus(): AlertChannelStatus {
    return {
      channelId: this.id,
      label: this.label,
      notification: getNotificationPermission(),
      audio: getAudioStatus(this.audioCtx),
      vibration:
        typeof navigator !== "undefined" && typeof navigator.vibrate === "function" ? "supported" : "unsupported",
      notificationResult: this.notificationResult,
      vibrationBlocked: this.vibrationBlocked || undefined,
    };
  }
}

function getAudioContextConstructor(): typeof AudioContext | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  );
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  try {
    // Not `.ready`, which never settles when no worker is registered.
    const registration = await navigator.serviceWorker?.getRegistration();
    return registration?.active ? registration : undefined;
  } catch (err) {
    logger.warn("safe-return.service-worker-lookup-failed", { error: describeError(err) });
    return undefined;
  }
}

async function closeAlarmNotifications(): Promise<void> {
  try {
    const registration = await getServiceWorkerRegistration();
    const shown = await registration?.getNotifications({ tag: ALARM_STORAGE_TAG });
    shown?.forEach((notification) => notification.close());
  } catch (err) {
    logger.warn("safe-return.notification-close-failed", { error: describeError(err) });
  }
}

function getAudioStatus(ctx: AudioContext | null): AlertChannelStatus["audio"] {
  if (!getAudioContextConstructor()) return "unsupported";
  if (ctx?.state === "running") return "unlocked";
  return "locked";
}

function getNotificationPermission(): AlertPermissionState {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
