import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isEchoedValue, isWakeGap, liveSeconds, subscribeToWake, watchWake, withRunning, type TimerReading, type WakeEnvironment } from './live-timer';

const MINUTE = 60_000;
const T0 = Date.UTC(2026, 11, 28, 15, 0, 0);

const reading = (seconds: number, running: boolean, atMs = T0): TimerReading => ({ seconds, running, atMs });

describe('liveSeconds (R24)', () => {
  it('adds the time since the server reading while running', () => {
    expect(liveSeconds(reading(100, true), T0)).toBe(100);
    expect(liveSeconds(reading(100, true), T0 + 1_000)).toBe(101);
    expect(liveSeconds(reading(100, true), T0 + 5_999)).toBe(105);
  });

  it('stays correct after a 10-minute gap between ticks (iPad asleep)', () => {
    const r = reading(100, true);
    // Two normal ticks, one second apart...
    const shown = [T0 + 1_000, T0 + 2_000].map((now) => liveSeconds(r, now));
    expect(shown).toEqual([101, 102]);
    // ...then nothing for ten minutes. The next tick is not "103": it is the real time.
    expect(liveSeconds(r, T0 + 2_000 + 10 * MINUTE)).toBe(100 + 2 + 600);
    // And it carries on from there.
    expect(liveSeconds(r, T0 + 3_000 + 10 * MINUTE)).toBe(100 + 3 + 600);
  });

  it('does not move while paused or stopped, however long the gap', () => {
    expect(liveSeconds(reading(100, false), T0 + 10 * MINUTE)).toBe(100);
  });

  it('never takes time off when the device clock jumps backwards', () => {
    expect(liveSeconds(reading(100, true), T0 - 5 * MINUTE)).toBe(100);
  });

  it('treats a missing or negative server value as zero', () => {
    expect(liveSeconds(reading(-5, false), T0)).toBe(0);
    expect(liveSeconds(reading(Number.NaN, true), T0 + 3_000)).toBe(3);
  });
});

describe('withRunning (R24)', () => {
  it('pausing freezes the value on screen, even right after a long sleep', () => {
    const paused = withRunning(reading(100, true), false, T0 + 10 * MINUTE);
    expect(paused).toEqual({ seconds: 700, running: false, atMs: T0 + 10 * MINUTE });
    expect(liveSeconds(paused, T0 + 30 * MINUTE)).toBe(700);
  });

  it('resuming counts from the moment of resuming, not from the old reading', () => {
    const resumed = withRunning(reading(700, false, T0), true, T0 + 20 * MINUTE);
    expect(liveSeconds(resumed, T0 + 20 * MINUTE)).toBe(700);
    expect(liveSeconds(resumed, T0 + 20 * MINUTE + 4_000)).toBe(704);
  });

  it('leaves the reading alone when nothing changed', () => {
    const r = reading(100, true);
    expect(withRunning(r, true, T0 + MINUTE)).toBe(r);
  });
});

describe('isEchoedValue (R24)', () => {
  it('recognises the value the timer just reported, handed back by its parent', () => {
    expect(isEchoedValue(101, 101, 101)).toBe(true);
    expect(isEchoedValue(101, 101, 102)).toBe(true); // the next tick is already on screen
  });

  it('takes a different number as a new server reading', () => {
    expect(isEchoedValue(700, 101, 101)).toBe(false);
    expect(isEchoedValue(0, null, 0)).toBe(false);
  });

  it('takes an old reported number as new when the screen has moved on', () => {
    // e.g. the page showed 0 for a stopped session, then the parent restores 250.
    expect(isEchoedValue(250, 250, 0)).toBe(false);
  });
});

describe('isWakeGap', () => {
  it('flags a gap far longer than one tick', () => {
    expect(isWakeGap(T0, T0 + 1_000)).toBe(false);
    expect(isWakeGap(T0, T0 + 4_999)).toBe(false);
    expect(isWakeGap(T0, T0 + 5_000)).toBe(true);
    expect(isWakeGap(T0, T0 + 10 * MINUTE)).toBe(true);
  });
});

const fakeEnvironment = (visibilityState = 'visible') => {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { visibilityState });
  return { win, doc } satisfies WakeEnvironment;
};

describe('subscribeToWake (R24)', () => {
  it('fires when the tab is shown again, the page is restored, the window is focused or the network returns', () => {
    const env = fakeEnvironment();
    const onWake = vi.fn();
    subscribeToWake(onWake, env);

    env.doc.dispatchEvent(new Event('visibilitychange'));
    env.win.dispatchEvent(new Event('pageshow'));
    env.win.dispatchEvent(new Event('focus'));
    env.win.dispatchEvent(new Event('online'));

    expect(onWake).toHaveBeenCalledTimes(4);
  });

  it('ignores the tab being hidden', () => {
    const env = fakeEnvironment('hidden');
    const onWake = vi.fn();
    subscribeToWake(onWake, env);

    env.doc.dispatchEvent(new Event('visibilitychange'));

    expect(onWake).not.toHaveBeenCalled();
  });

  it('stops listening once unsubscribed', () => {
    const env = fakeEnvironment();
    const onWake = vi.fn();
    subscribeToWake(onWake, env)();

    env.doc.dispatchEvent(new Event('visibilitychange'));
    env.win.dispatchEvent(new Event('focus'));

    expect(onWake).not.toHaveBeenCalled();
  });

  it('does nothing outside a browser', () => {
    expect(() => subscribeToWake(vi.fn(), null)()).not.toThrow();
  });
});

describe('watchWake (R24)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays quiet while the heartbeat is regular', () => {
    const onWake = vi.fn();
    const stop = watchWake(onWake, { env: fakeEnvironment() });

    vi.advanceTimersByTime(30_000);

    expect(onWake).not.toHaveBeenCalled();
    stop();
  });

  it('notices a sleep that fired no browser event (clock jumps 10 minutes between heartbeats)', () => {
    const onWake = vi.fn();
    const stop = watchWake(onWake, { env: fakeEnvironment() });

    vi.advanceTimersByTime(3_000);
    vi.setSystemTime(T0 + 3_000 + 10 * MINUTE); // asleep: the clock moved, no timer ran
    vi.advanceTimersByTime(1_000);

    expect(onWake).toHaveBeenCalledTimes(1);
    stop();
  });

  it('does not treat a throttled hidden tab as a wake-up', () => {
    const onWake = vi.fn();
    const stop = watchWake(onWake, { env: fakeEnvironment('hidden') });

    vi.setSystemTime(T0 + 10 * MINUTE);
    vi.advanceTimersByTime(1_000);

    expect(onWake).not.toHaveBeenCalled();
    stop();
  });

  it('acts once when several wake signals arrive together', () => {
    const env = fakeEnvironment();
    const onWake = vi.fn();
    const stop = watchWake(onWake, { env });

    env.doc.dispatchEvent(new Event('visibilitychange'));
    env.win.dispatchEvent(new Event('pageshow'));
    env.win.dispatchEvent(new Event('focus'));
    expect(onWake).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2_500);
    env.win.dispatchEvent(new Event('focus'));
    expect(onWake).toHaveBeenCalledTimes(2);
    stop();
  });

  it('stops watching once stopped', () => {
    const env = fakeEnvironment();
    const onWake = vi.fn();
    watchWake(onWake, { env })();

    env.win.dispatchEvent(new Event('focus'));
    vi.setSystemTime(T0 + 10 * MINUTE);
    vi.advanceTimersByTime(5_000);

    expect(onWake).not.toHaveBeenCalled();
  });
});
