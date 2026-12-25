// P2-01: scheduling an install before the shop's est. completion date warns but
// doesn't block. Dates compare as calendar days in app time (the app keeps
// America/Chicago wall-clock time), so an install on the completion day is fine.

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;
const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" for a date string or Date, or null when there's no usable date. */
export const calendarDay = (value: string | Date | null | undefined): string | null => {
  if (!value) return null;
  if (typeof value === 'string') {
    const match = DAY_PATTERN.exec(value.trim());
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/**
 * The shop's est. completion day when the install day is earlier than it, else null.
 * No warning when either date is missing (for example a cleared est. completion date).
 */
export const installBeforeShopCompletion = (
  installDate: string | Date | null | undefined,
  shopEstCompletionDate: string | Date | null | undefined,
): string | null => {
  const installDay = calendarDay(installDate);
  const shopDay = calendarDay(shopEstCompletionDate);
  if (!installDay || !shopDay) return null;
  return installDay < shopDay ? shopDay : null;
};

/**
 * Both days when a saved install date is before the shop's est. completion date, else null.
 * Used for the standing message on the install details page.
 */
export const installDateConflict = (
  installDate: string | Date | null | undefined,
  shopEstCompletionDate: string | Date | null | undefined,
): { installDay: string; shopDay: string } | null => {
  const shopDay = installBeforeShopCompletion(installDate, shopEstCompletionDate);
  const installDay = calendarDay(installDate);
  return shopDay && installDay ? { installDay, shopDay } : null;
};

/** "Dec 30, 2026" for a "YYYY-MM-DD" day. */
export const formatCalendarDay = (day: string): string => {
  const match = DAY_PATTERN.exec(day);
  if (!match) return day;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
};
