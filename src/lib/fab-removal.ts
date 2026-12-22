// Delete / archive / restore a FAB after a scope change (POST MVP P1-01).

export type FabRemovalAction = 'delete' | 'archive';

export const REMOVED_FAB_STATUS_SLUGS = ['deleted', 'archived'] as const;

export const MIN_REMOVAL_REASON_LENGTH = 3;

// Once a FAB reaches Sales Check (SCT) other people have work under way on it,
// so the dialog warns harder: timers get stopped and shop schedules cleared.
const LATE_STAGES = new Set([
  'sales_ct',
  'slab_smith_request',
  'final_programming',
  'cut_list',
  'cnc',
  'shop',
  'resurface_scheduling',
  'install_scheduling',
  'install_completion',
]);

export function isLateStage(stage: string | null | undefined): boolean {
  return !!stage && LATE_STAGES.has(stage.trim().toLowerCase());
}

export function isRemovedStatus(statusSlug: string | null | undefined): boolean {
  return !!statusSlug && (REMOVED_FAB_STATUS_SLUGS as readonly string[]).includes(statusSlug);
}

/** Returns an error message, or null when the reason is acceptable. */
export function validateRemovalReason(reason: string): string | null {
  if (reason.trim().length < MIN_REMOVAL_REASON_LENGTH) {
    return `Give a reason (at least ${MIN_REMOVAL_REASON_LENGTH} characters).`;
  }
  return null;
}

export function removalCopy(action: FabRemovalAction) {
  return action === 'delete'
    ? {
        title: 'Delete FAB',
        verb: 'Delete',
        done: 'FAB deleted',
        explain: 'The FAB disappears from every widget, list, calendar and report. This can’t be undone.',
      }
    : {
        title: 'Archive FAB',
        verb: 'Archive',
        done: 'FAB archived',
        explain:
          'The FAB is hidden from every widget, list, calendar and report, but can be restored later from View All Fabs → Archived.',
      };
}

interface RemovalSummary {
  timers_stopped?: Record<string, number>;
  cad_sessions_ended?: Record<string, number>;
  shop_plans_unscheduled?: number;
}

/** One line for the success toast, e.g. "2 timers stopped, 1 shop plan unscheduled". */
export function describeRemovalCleanup(summary: RemovalSummary | undefined): string {
  if (!summary) return '';
  const total = (counts?: Record<string, number>) => Object.values(counts ?? {}).reduce((a, b) => a + b, 0);
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const parts: string[] = [];
  const timers = total(summary.timers_stopped);
  const sessions = total(summary.cad_sessions_ended);
  const plans = summary.shop_plans_unscheduled ?? 0;
  if (timers) parts.push(`${plural(timers, 'timer')} stopped`);
  if (sessions) parts.push(`${plural(sessions, 'CAD session')} ended`);
  if (plans) parts.push(`${plural(plans, 'shop plan')} unscheduled`);
  return parts.join(', ');
}

/** The API's error message (FastAPI `detail`) from an RTK Query error, or a fallback. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const err = error as { data?: { detail?: unknown; message?: unknown }; message?: unknown } | undefined;
  const detail = err?.data?.detail ?? err?.data?.message ?? err?.message;
  return typeof detail === 'string' && detail ? detail : fallback;
}
