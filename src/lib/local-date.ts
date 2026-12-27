/**
 * Read a date from the API for display. A bare day ("2026-12-21") is that calendar day;
 * `new Date()` reads it as midnight UTC, which shows as the day before in US time.
 */
export const localDate = (value: string | number | Date): Date =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
