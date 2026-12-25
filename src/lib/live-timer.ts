// Running timers on screen (R24).
//
// A timer never counts its own ticks: an iPad that goes to sleep stops the
// ticks, so a counted timer falls behind by however long it slept. Instead the
// server says how many seconds have been worked (its start time minus paused
// time), and the screen adds the wall-clock time that has passed since that
// reading arrived. Every tick, and every wake-up, works the value out again
// from the clock, so a gap between ticks cannot make it drift.

/** What the server last said about a timer, and when this device heard it. */
export interface TimerReading {
  /** Seconds worked according to the server, paused time left out. */
  seconds: number;
  /** Whether the timer was running at that moment. */
  running: boolean;
  /** This device's clock (ms) when the reading arrived. */
  atMs: number;
}

/** Seconds to show at `nowMs`: the reading, plus the time since it arrived while running. */
export const liveSeconds = (reading: TimerReading, nowMs: number): number => {
  const base = Math.max(0, Math.floor(reading.seconds || 0));
  if (!reading.running) return base;
  // A device clock that jumps backwards must not take time off the timer.
  return base + Math.max(0, Math.floor((nowMs - reading.atMs) / 1000));
};

/**
 * Start or stop counting (Start/Resume/Pause pressed) without losing what is
 * on screen: the shown value becomes the new base, counted from `nowMs`.
 */
export const withRunning = (reading: TimerReading, running: boolean, nowMs: number): TimerReading =>
  reading.running === running ? reading : { seconds: liveSeconds(reading, nowMs), running, atMs: nowMs };

/**
 * The timer pages keep one "total time" value: the timer reports the seconds
 * on screen to its parent, and the parent hands that same value back as if it
 * were a server reading. True when `value` is such an echo (the number last
 * reported, and still what is on screen give or take the tick in flight), so
 * it must not restart the count.
 */
export const isEchoedValue = (value: number, lastReported: number | null, shownSeconds: number): boolean =>
  value === lastReported && Math.abs(shownSeconds - value) <= 2;

/** A gap this long between one-second ticks means the device was asleep or the tab was frozen. */
export const WAKE_GAP_MS = 5_000;

export const isWakeGap = (lastTickMs: number, nowMs: number, gapMs: number = WAKE_GAP_MS): boolean =>
  nowMs - lastTickMs >= gapMs;

type Listenable = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

export interface WakeEnvironment {
  win: Listenable;
  doc: Listenable & { visibilityState?: string };
}

const browserEnvironment = (): WakeEnvironment | null =>
  typeof window === 'undefined' || typeof document === 'undefined' ? null : { win: window, doc: document };

/**
 * Calls `onWake` whenever the page comes back: the tab is shown again, the
 * page is restored from the back/forward cache, the window regains focus, or
 * the connection returns. Returns the unsubscribe function.
 */
export const subscribeToWake = (onWake: () => void, env: WakeEnvironment | null = browserEnvironment()): (() => void) => {
  if (!env) return () => {};
  const { win, doc } = env;
  const onVisibility = () => {
    if (doc.visibilityState === undefined || doc.visibilityState === 'visible') onWake();
  };
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pageshow', onWake);
  win.addEventListener('focus', onWake);
  win.addEventListener('online', onWake);
  return () => {
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pageshow', onWake);
    win.removeEventListener('focus', onWake);
    win.removeEventListener('online', onWake);
  };
};

export interface WakeWatcherOptions {
  env?: WakeEnvironment | null;
  now?: () => number;
  /** Heartbeat used to spot a sleep that fired no browser event. */
  heartbeatMs?: number;
  /** Several wake signals usually arrive together; act on them once. */
  minGapMs?: number;
}

/**
 * Like subscribeToWake, but also notices a sleep the browser did not announce
 * (a long gap between heartbeats while the page is visible), and calls
 * `onWake` at most once per `minGapMs`. Use it to refetch from the server.
 */
export const watchWake = (onWake: () => void, options: WakeWatcherOptions = {}): (() => void) => {
  const { now = () => Date.now(), heartbeatMs = 1_000, minGapMs = 2_000 } = options;
  const env = options.env === undefined ? browserEnvironment() : options.env;
  let lastBeat = now();
  let lastWake = -Infinity;

  const wake = () => {
    const t = now();
    lastBeat = t;
    if (t - lastWake < minGapMs) return;
    lastWake = t;
    onWake();
  };

  const heartbeat = setInterval(() => {
    const t = now();
    const slept = isWakeGap(lastBeat, t);
    lastBeat = t;
    // A hidden tab is throttled by the browser; that is not a wake-up.
    if (slept && (!env || env.doc.visibilityState === undefined || env.doc.visibilityState === 'visible')) wake();
  }, heartbeatMs);
  const unsubscribe = subscribeToWake(wake, env);

  return () => {
    clearInterval(heartbeat);
    unsubscribe();
  };
};
