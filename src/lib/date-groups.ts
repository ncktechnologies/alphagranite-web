import { format, isValid, parseISO } from 'date-fns';

/**
 * Date-grouped tables (the Jobs widgets, Cut List, Need to Invoice) show one header at
 * the top and a group row per date. These helpers work out the groups, the totals shown
 * in a group row, and how many columns the date label may span.
 */

export const NO_DATE_GROUP = 'No Dates';
export const INVALID_DATE_GROUP = 'Invalid Dates';

export interface DateGroup<T> {
  /** `yyyy-MM-dd`, or one of the "No Dates" / "Invalid Dates" buckets. */
  key: string;
  rows: T[];
}

export interface MonthGroup<T> {
  /** `MMMM yyyy`, or one of the "No Dates" / "Invalid Dates" buckets. */
  key: string;
  dates: DateGroup<T>[];
  rows: T[];
}

/**
 * Groups rows by calendar date, keeping the order the rows arrive in (so the table's
 * sort decides the order of the groups). `toDateKey` turns a row into `yyyy-MM-dd`,
 * `''` for an unreadable date, or `null` when the row has no date.
 */
export function groupRowsByDate<T>(rows: T[], toDateKey: (row: T) => string | null): DateGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    let key: string;
    try {
      const value = toDateKey(row);
      key = value === null ? NO_DATE_GROUP : value || INVALID_DATE_GROUP;
    } catch {
      key = INVALID_DATE_GROUP;
    }
    const bucket = groups.get(key);
    if (bucket) bucket.push(row);
    else groups.set(key, [row]);
  }
  return [...groups].map(([key, groupRows]) => ({ key, rows: groupRows }));
}

const monthKeyOf = (dateKey: string): string => {
  if (dateKey === NO_DATE_GROUP || dateKey === INVALID_DATE_GROUP) return dateKey;
  const parsed = parseISO(dateKey);
  return isValid(parsed) ? format(parsed, 'MMMM yyyy') : INVALID_DATE_GROUP;
};

/** Month → dates, in the order the rows arrive. */
export function groupRowsByMonth<T>(rows: T[], toDateKey: (row: T) => string | null): MonthGroup<T>[] {
  const months = new Map<string, DateGroup<T>[]>();
  for (const dateGroup of groupRowsByDate(rows, toDateKey)) {
    const monthKey = monthKeyOf(dateGroup.key);
    // A date the month can't be read from is filed with the other unreadable dates.
    const group = monthKey === INVALID_DATE_GROUP ? { ...dateGroup, key: INVALID_DATE_GROUP } : dateGroup;
    const bucket = months.get(monthKey);
    if (!bucket) {
      months.set(monthKey, [group]);
      continue;
    }
    const existing = bucket.find((entry) => entry.key === group.key);
    if (existing) existing.rows.push(...group.rows);
    else bucket.push(group);
  }
  return [...months].map(([key, dates]) => ({
    key,
    dates,
    rows: dates.flatMap((date) => date.rows),
  }));
}

/** Sum of each listed column over the rows; text that isn't a number counts as 0. */
export function sumColumns<T>(
  rows: T[],
  columnIds: string[],
  getValue: (row: T, columnId: string) => unknown,
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const columnId of columnIds) {
    totals[columnId] = rows.reduce((sum, row) => {
      const value = getValue(row, columnId);
      const number = typeof value === 'number' ? value : parseFloat(String(value));
      return sum + (Number.isNaN(number) ? 0 : number);
    }, 0);
  }
  return totals;
}

/**
 * How many leading columns the date label covers in a group row: every column up to the
 * first one that shows a total, and at least one. With no total columns in view the
 * label runs the full width of the table.
 */
export function groupLabelSpan(visibleColumnIds: string[], totalColumnIds: string[]): number {
  if (!visibleColumnIds.length) return 1;
  const firstTotal = visibleColumnIds.findIndex((id) => totalColumnIds.includes(id));
  if (firstTotal === -1) return visibleColumnIds.length;
  return Math.max(1, firstTotal);
}

/** `1 FAB`, `5 FABs`. */
export function groupCountLabel(count: number, noun: [string, string] = ['row', 'rows']): string {
  return `${count} ${count === 1 ? noun[0] : noun[1]}`;
}

/** `12/25/2026` for a `yyyy-MM-dd` key; bucket names and unreadable keys are shown as they are. */
export function dateGroupLabel(key: string, formatDate: (date: Date) => string): string {
  try {
    const parsed = parseISO(key);
    return isValid(parsed) ? formatDate(parsed) || key : key;
  } catch {
    return key;
  }
}
