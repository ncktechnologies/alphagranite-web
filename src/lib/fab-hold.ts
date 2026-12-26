// Who put a FAB ON HOLD (R06). This is the FAB-level ON HOLD switch, not the
// "on hold" pause inside a CAD timer session.
import { format } from 'date-fns';

/** `hold_info` on the FAB details response. */
export interface FabHoldInfo {
  on_hold: boolean;
  set_by_user?: string | null;
  set_by_user_id?: number | null;
  department?: string | null;
  role?: string | null;
  set_at?: string | null;
  reason?: string | null;
  /** `hold_event` = recorded when it was set; `request_log` = worked out from the older request log. */
  source?: string | null;
}

export const MAX_HOLD_REASON_LENGTH = 1000;

/** The reason to send with the hold switch: trimmed, cut to the API limit, or undefined when empty. */
export function holdReasonParam(reason: string | null | undefined): string | undefined {
  const trimmed = (reason ?? '').trim();
  return trimmed ? trimmed.slice(0, MAX_HOLD_REASON_LENGTH) : undefined;
}

/** "20 Dec 2026, 2:05 PM" for a server timestamp, or '' when it can't be read. */
export function formatHoldTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return isNaN(date.getTime()) ? '' : format(date, 'd MMM yyyy, h:mm a');
}

/** "Jane Smith (Shop)", or just the name when no department or role is known. */
export function holdPersonLabel(info: Pick<FabHoldInfo, 'set_by_user' | 'department' | 'role'>): string {
  const name = (info.set_by_user ?? '').trim();
  if (!name) return '';
  const group = (info.department ?? '').trim() || (info.role ?? '').trim();
  return group ? `${name} (${group})` : name;
}

/**
 * "On hold by Jane Smith (Shop) on 20 Dec 2026, 2:05 PM", or null when the FAB
 * isn't on hold or nobody is recorded (FABs put on hold before this was tracked):
 * better to show nothing than a wrong name.
 */
export function describeHold(info: FabHoldInfo | null | undefined): string | null {
  if (!info?.on_hold) return null;
  const person = holdPersonLabel(info);
  if (!person) return null;
  const when = formatHoldTime(info.set_at);
  return when ? `On hold by ${person} on ${when}` : `On hold by ${person}`;
}
