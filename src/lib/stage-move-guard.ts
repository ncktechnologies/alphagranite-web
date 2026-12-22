// The API refuses to move a FAB's stage while a timer is running on it (409). Its body is
// { detail: { message, details: { fab_id, running_timers: [{ timer, label, fab_id, user_name }] } } }.

export interface RunningTimer {
  timer: string;
  label?: string;
  fab_id: number;
  user_id?: number | null;
  user_name?: string;
}

// Where each timer is run from; templater and installer timers have their own timer pages.
const TIMER_PAGES: Record<string, (fabId: number) => string> = {
  drafting: (fabId) => `/job/draft/${fabId}`,
  cnc: (fabId) => `/job/cnc/${fabId}`,
  final_programming: (fabId) => `/job/final-programming/${fabId}`,
  slabsmith: (fabId) => `/job/slab-smith/${fabId}`,
  operator: (fabId) => `/shop/fab/${fabId}`,
  shop_cut_plan: (fabId) => `/shop/fab/${fabId}`,
};

/** The running timers in a 409 stage-move refusal, or [] for any other error body. */
export function runningTimersFromError(data: unknown): RunningTimer[] {
  const detail = (data as { detail?: { details?: { running_timers?: unknown } } } | null)?.detail;
  const timers = detail?.details?.running_timers;
  return Array.isArray(timers) ? (timers as RunningTimer[]) : [];
}

/** The page holding the first timer that has one, or null. */
export function runningTimerPage(timers: RunningTimer[]): string | null {
  for (const timer of timers) {
    const page = TIMER_PAGES[timer.timer];
    if (page && timer.fab_id) return page(timer.fab_id);
  }
  return null;
}
