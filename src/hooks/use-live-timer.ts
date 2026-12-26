import { useEffect, useRef, useState } from 'react';
import { isEchoedValue, liveSeconds, subscribeToWake, watchWake, withRunning, type TimerReading } from '@/lib/live-timer';

interface LiveTimerOptions {
  /**
   * This device's clock (ms) when `serverSeconds` arrived, e.g. RTK Query's
   * `fulfilledTimeStamp`. Without it, the moment the value was first seen is used.
   */
  receivedAtMs?: number;
  /** Told the value on screen each time it changes while the timer runs. */
  onChange?: (seconds: number) => void;
}

/**
 * Seconds to show for a timer (R24): the server's worked seconds plus the
 * wall-clock time since that reading, worked out again every second and every
 * time the page wakes up. Ticks are never counted, so a sleeping iPad cannot
 * make the timer fall behind.
 *
 * A parent may hand the `onChange` value straight back as `serverSeconds`
 * (the timer pages keep one "total time" state); that echo is ignored.
 */
export function useLiveTimerSeconds(serverSeconds: number, running: boolean, options: LiveTimerOptions = {}): number {
  const { receivedAtMs, onChange } = options;
  const [reading, setReading] = useState<TimerReading>(() => ({
    seconds: serverSeconds,
    running,
    atMs: receivedAtMs ?? Date.now(),
  }));
  const [now, setNow] = useState(() => Date.now());
  const reported = useRef<number | null>(null);
  const shown = useRef(serverSeconds);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // A new reading from the server.
  useEffect(() => {
    // Our own value handed back by the parent is not a new reading.
    if (receivedAtMs === undefined && isEchoedValue(serverSeconds, reported.current, shown.current)) return;
    const t = Date.now();
    setReading((prev) => ({ seconds: serverSeconds, running: prev.running, atMs: receivedAtMs ?? t }));
    setNow(t);
  }, [serverSeconds, receivedAtMs]);

  // Started, paused or resumed.
  useEffect(() => {
    const t = Date.now();
    setReading((prev) => withRunning(prev, running, t));
    setNow(t);
  }, [running]);

  // While running: look at the clock every second, and straight away on waking.
  useEffect(() => {
    if (!running) return;
    const update = () => setNow(Date.now());
    const id = window.setInterval(update, 1000);
    const unsubscribe = subscribeToWake(update);
    return () => {
      window.clearInterval(id);
      unsubscribe();
    };
  }, [running]);

  const seconds = liveSeconds(reading, now);
  shown.current = seconds;

  useEffect(() => {
    if (!reading.running || reported.current === seconds) return;
    reported.current = seconds;
    onChangeRef.current?.(seconds);
  }, [seconds, reading.running]);

  return seconds;
}

/**
 * Runs `onWake` when the page comes back from sleep or the background (see
 * watchWake). Timer screens use it to fetch the session again from the server.
 */
export function useWake(onWake: () => void, enabled: boolean = true): void {
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;

  useEffect(() => {
    if (!enabled) return;
    return watchWake(() => onWakeRef.current());
  }, [enabled]);
}
