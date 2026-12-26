// A FAB's Activity tab (SOW M4 T3): how each event of GET /fabs/{id}/activity
// is worded and grouped on the timeline.
import { format } from 'date-fns';
import type { AuditChange } from '@/lib/audit-log';

/** Extra facts of an event; which ones are present depends on its type. */
export interface FabActivityDetails {
  /** Names of the fields that changed (always sent). */
  fields?: string[];
  /** Old and new values, only sent to people who may see the Audit Log. */
  changes?: AuditChange[];
  on_hold?: boolean;
  reason?: string | null;
  stage_label?: string | null;
  /** Where the event was read from when it is not a recorded change (e.g. 'request_log', 'fab_dates'). */
  source?: string;
  /** Table the changed record is in. */
  table?: string;
  [key: string]: unknown;
}

export interface FabActivityEvent {
  id: string;
  at: string;
  user: string | null;
  user_id: number | null;
  department: string | null;
  /** True when the department is where the person works today, not where they worked at the time. */
  department_is_current?: boolean;
  type: string;
  summary: string;
  details: FabActivityDetails;
}

export type ActivityTone = 'neutral' | 'warning' | 'success' | 'info' | 'danger';

export interface ActivityTypeMeta {
  /** Name on the filter chip. */
  label: string;
  /** Which icon the timeline shows (resolved to a lucide icon by the component). */
  icon: 'pause' | 'play' | 'stage' | 'edit' | 'calendar' | 'shop' | 'revision' | 'cost' | 'archive' | 'timer' | 'note' | 'file' | 'created';
  tone: ActivityTone;
}

const TYPE_META: Record<string, ActivityTypeMeta> = {
  hold: { label: 'On hold', icon: 'pause', tone: 'warning' },
  stage: { label: 'Stage changes', icon: 'stage', tone: 'info' },
  change: { label: 'Edits', icon: 'edit', tone: 'neutral' },
  schedule: { label: 'Scheduling', icon: 'calendar', tone: 'info' },
  shop_plan: { label: 'Shop plans', icon: 'shop', tone: 'info' },
  revision: { label: 'Revisions', icon: 'revision', tone: 'warning' },
  cost: { label: 'Cost of stone', icon: 'cost', tone: 'neutral' },
  removal: { label: 'Delete / archive', icon: 'archive', tone: 'danger' },
  timer: { label: 'Timers', icon: 'timer', tone: 'neutral' },
  note: { label: 'Notes', icon: 'note', tone: 'neutral' },
  file: { label: 'Files', icon: 'file', tone: 'neutral' },
  created: { label: 'Created', icon: 'created', tone: 'success' },
};

const UNKNOWN_TYPE: ActivityTypeMeta = { label: 'Other', icon: 'edit', tone: 'neutral' };

/** Label, icon and colour for an event type; a release from hold reads as good news. */
export function activityTypeMeta(event: Pick<FabActivityEvent, 'type' | 'details'> | string): ActivityTypeMeta {
  const type = typeof event === 'string' ? event : event.type;
  const meta = TYPE_META[type] ?? UNKNOWN_TYPE;
  if (typeof event !== 'string' && type === 'hold' && event.details?.on_hold === false) {
    return { ...meta, icon: 'play', tone: 'success' };
  }
  return meta;
}

/** "Jane Smith (Shop)", "Jane Smith", or '' when nobody is recorded (e.g. a stage date on the FAB). */
export function activityPerson(event: Pick<FabActivityEvent, 'user' | 'department'>): string {
  const name = (event.user ?? '').trim();
  if (!name) return '';
  const department = (event.department ?? '').trim();
  return department ? `${name} (${department})` : name;
}

/** "3 Nov 2026, 2:05 PM" for a server timestamp, or '' when it can't be read. */
export function formatActivityTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return isNaN(date.getTime()) ? '' : format(date, 'd MMM yyyy, h:mm a');
}

/** "2:05 PM": the time of day, used under a day heading. */
export function formatActivityClock(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return isNaN(date.getTime()) ? '' : format(date, 'h:mm a');
}

/**
 * The headline of an event. Holds name the person, the way the FAB banner does:
 * "On hold by Jane Smith (Shop)" / "Released from hold by Ada Admin (Office)".
 */
export function activityTitle(event: FabActivityEvent): string {
  if (event.type === 'hold') {
    const person = activityPerson(event);
    const what = event.details?.on_hold === false ? 'Released from hold' : 'On hold';
    return person ? `${what} by ${person}` : what;
  }
  return (event.summary ?? '').trim() || activityTypeMeta(event).label;
}

/**
 * The line under the headline, parts joined with " · ":
 * hold: "3 Nov 2026, 2:05 PM · Waiting on customer sink"; others: "Jane Smith (Shop) · 3 Nov 2026, 2:05 PM".
 */
export function activityByline(event: FabActivityEvent, options: { withDate?: boolean } = {}): string {
  const when = options.withDate === false ? formatActivityClock(event.at) : formatActivityTime(event.at);
  const parts: string[] = [];
  if (event.type === 'hold') {
    if (when) parts.push(when);
    const reason = String(event.details?.reason ?? '').trim();
    if (reason) parts.push(reason);
    else if (event.details?.on_hold !== false && event.details?.source !== 'request_log') parts.push('No reason was given');
  } else {
    const person = activityPerson(event);
    if (person) parts.push(person);
    if (when) parts.push(when);
    const stage = event.type === 'note' ? String(event.details?.stage_label ?? '').trim() : '';
    if (stage) parts.push(stage);
  }
  return parts.join(' · ');
}

/** Small print for facts that need a caveat. */
export function activityFootnote(event: FabActivityEvent): string | null {
  if (event.details?.source === 'request_log') {
    return 'From before holds were recorded: the department shown is where this person works today.';
  }
  if (event.details?.source === 'fab_dates') {
    return 'From the stage date saved on the FAB; who did it was not recorded.';
  }
  return null;
}

export interface ActivityDay {
  /** "2026-11-03" */
  key: string;
  /** "Tuesday, 3 November 2026" */
  label: string;
  events: FabActivityEvent[];
}

/** Events grouped under day headings, keeping the order they came in. */
export function groupActivityByDay(events: FabActivityEvent[]): ActivityDay[] {
  const days: ActivityDay[] = [];
  for (const event of events) {
    const date = new Date(event.at);
    const valid = !isNaN(date.getTime());
    const key = valid ? format(date, 'yyyy-MM-dd') : 'unknown';
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      day = { key, label: valid ? format(date, 'EEEE, d MMMM yyyy') : 'Date not recorded', events: [] };
      days.push(day);
    }
    day.events.push(event);
  }
  return days;
}

/** Filter chips: every type that has events, in the API's order, with its count. */
export function activityTypeChips(
  types: string[] | undefined,
  counts: Record<string, number> | undefined,
): { type: string; label: string; count: number }[] {
  const known = types?.length ? types : Object.keys(counts ?? {});
  return known
    .filter((type) => (counts?.[type] ?? 0) > 0)
    .map((type) => ({ type, label: activityTypeMeta(type).label, count: counts?.[type] ?? 0 }));
}
