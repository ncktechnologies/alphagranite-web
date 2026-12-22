import { describe, expect, it } from 'vitest';
import { runningTimerPage, runningTimersFromError } from './stage-move-guard';

const body = (timers: unknown) => ({
  detail: { success: false, message: 'FAB #12 can\'t change stage…', details: { fab_id: 12, running_timers: timers } },
});

describe('runningTimersFromError', () => {
  it('reads the running timers from a 409 body', () => {
    const timers = [{ timer: 'drafting', label: 'Drafting', fab_id: 12, user_name: 'Jane Smith' }];
    expect(runningTimersFromError(body(timers))).toEqual(timers);
  });

  it('returns [] for other errors', () => {
    expect(runningTimersFromError({ detail: 'Not found' })).toEqual([]);
    expect(runningTimersFromError({ detail: [{ msg: 'field required' }] })).toEqual([]);
    expect(runningTimersFromError(undefined)).toEqual([]);
  });
});

describe('runningTimerPage', () => {
  it('links to the page the timer runs on', () => {
    expect(runningTimerPage([{ timer: 'drafting', fab_id: 12 }])).toBe('/job/draft/12');
    expect(runningTimerPage([{ timer: 'shop_cut_plan', fab_id: 7 }])).toBe('/shop/fab/7');
  });

  it('skips timers without a FAB page', () => {
    expect(runningTimerPage([{ timer: 'templater', fab_id: 12 }, { timer: 'cnc', fab_id: 12 }])).toBe('/job/cnc/12');
    expect(runningTimerPage([{ timer: 'installer', fab_id: 12 }])).toBeNull();
  });
});
