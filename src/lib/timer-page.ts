// Installer and templater timers belong to one FAB of a job. The pages are
// /jobs/:job_id/<kind>/timer?fab_id=:fab_id; without a FAB they show the job's latest timer.

export type TimerKind = 'installer' | 'templater';

/** A usable FAB id, or undefined for a missing or malformed one ("", "undefined", 0). */
export function toFabId(value: unknown): number | undefined {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

export function timerPagePath(kind: TimerKind, jobId: number | string, fabId?: unknown): string {
  const fab = toFabId(fabId);
  return `/jobs/${jobId}/${kind}/timer${fab ? `?fab_id=${fab}` : ''}`;
}

/**
 * What to tell the person when a timer action fails with 404, or null for other errors:
 * the API client already shows those but keeps 404s quiet.
 */
export function quietTimerError(error: unknown, fallback: string): string | null {
  const { status, data } = (error ?? {}) as { status?: number; data?: any };
  if (status !== 404) return null;
  return data?.detail?.message || data?.message || fallback;
}
