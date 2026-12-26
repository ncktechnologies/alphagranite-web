/**
 * Saved user preferences (kept on the server, so they follow the user to any computer).
 *
 * What the user has on screen right now always wins: filters and the page kept for
 * this browser tab (so Back and refresh return to them) come first, then the saved
 * preference, then the table's built-in default.
 */

/** Same rule as the API: lower-case, starts with a letter or digit, up to 100 characters. */
const KEY_PATTERN = /^[a-z0-9][a-z0-9_.:-]{0,99}$/;

export const isPreferenceKey = (key: string) => KEY_PATTERN.test(key);

export const PAGE_SIZES = [5, 10, 25, 50, 100, 200];

/** Preference key for a table's page size, e.g. `table.view-all-fabs-table.page_size`. */
export const pageSizePreferenceKey = (tableId: string) =>
  `table.${tableId.toLowerCase().replace(/[^a-z0-9_.:-]+/g, '-')}.page_size`;

/** The salesperson SCT is filtered by when the page is opened. */
export const SCT_SALES_PERSON_PREFERENCE = 'sct.sales_person';

/** The filters View All Fabs and Manage Jobs open with. */
export const VIEW_ALL_FABS_VIEW_PREFERENCE = 'view-all-fabs.view';
export const MANAGE_JOBS_VIEW_PREFERENCE = 'manage-jobs.view';

/** A saved page size, or null when nothing usable is saved. */
export function parsePageSizePreference(value: unknown, sizes: number[] = PAGE_SIZES): number | null {
  const size = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof size === 'number' && Number.isInteger(size) && sizes.includes(size) ? size : null;
}

/**
 * The saved page size a table should switch to once it has loaded, or null to stay as
 * it is: nothing usable is saved, it already shows that size, or a size kept for this
 * browser tab (Back / refresh) is on screen and wins.
 */
export function pageSizeToApply(options: { saved: unknown; current: number; keptForTab: boolean }): number | null {
  const saved = parsePageSizePreference(options.saved);
  if (options.keptForTab || saved === null || saved === options.current) return null;
  return saved;
}

/**
 * Picks the starting value for a filter or page size: what is kept for this tab wins,
 * then the saved preference, then the built-in default.
 */
export function resolveInitialValue<T>(options: {
  /** Kept for this browser tab (Back / refresh). `undefined` when nothing is kept. */
  stored?: T | null;
  /** Saved preference. `undefined` or `null` when none is saved. */
  preference?: T | null;
  fallback: T;
}): T {
  const { stored, preference, fallback } = options;
  if (stored !== undefined && stored !== null) return stored;
  if (preference !== undefined && preference !== null) return preference;
  return fallback;
}

export interface SalesPersonOption {
  id?: number | string | null;
  name: string;
}

export interface SalesPersonPreference {
  id?: number | string | null;
  name: string;
}

/** Reads a saved salesperson default; anything else (or an old shape) counts as "not set". */
export function parseSalesPersonPreference(value: unknown): SalesPersonPreference | null {
  if (typeof value === 'string' && value.trim()) return { name: value.trim() };
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const { id, name } = value as { id?: unknown; name?: unknown };
    if (typeof name === 'string' && name.trim()) {
      return {
        name: name.trim(),
        id: typeof id === 'number' || typeof id === 'string' ? id : null,
      };
    }
  }
  return null;
}

/**
 * The filter value (the name shown in the Sales Person dropdown) for a saved default.
 * Matches on the person's id first, so a renamed employee is still found. Returns null
 * when the list is loaded and the person is no longer in it.
 */
export function salesPersonFilterForPreference(
  preference: SalesPersonPreference | null,
  salesPersons: SalesPersonOption[],
): string | null {
  if (!preference) return null;
  // The "No Sales Person" choice isn't a person in the list.
  if (preference.name === 'no_sales_person') return 'no_sales_person';
  if (!salesPersons.length) return preference.name;
  const byId =
    preference.id !== null && preference.id !== undefined
      ? salesPersons.find((person) => String(person.id) === String(preference.id))
      : undefined;
  const match = byId ?? salesPersons.find((person) => person.name === preference.name);
  return match ? match.name : null;
}

/** What to save for the current Sales Person filter; null for "All" (nothing to save). */
export function salesPersonPreferenceForFilter(
  filter: string | undefined,
  salesPersons: SalesPersonOption[],
): SalesPersonPreference | null {
  if (!filter || filter === 'all') return null;
  if (filter === 'no_sales_person') return { name: 'no_sales_person', id: null };
  const person = salesPersons.find((option) => option.name === filter);
  return { name: filter, id: person?.id ?? null };
}

export type DefaultFilterAction = 'none' | 'set' | 'is-default' | 'clear';

/**
 * What to offer next to a filter that can be saved as the user's default:
 * - `set`: a choice is showing that is not the saved default → "Set as my default"
 * - `is-default`: the saved default is showing → "My default", with a way to clear it
 * - `clear`: "All" is showing but a default is saved → "Clear my default"
 * - `none`: "All" is showing and nothing is saved
 */
export function defaultFilterAction(current: string | undefined, saved: string | null): DefaultFilterAction {
  const showingAll = !current || current === 'all';
  if (showingAll) return saved ? 'clear' : 'none';
  return current === saved ? 'is-default' : 'set';
}
