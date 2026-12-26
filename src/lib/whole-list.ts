import type { SortingState } from '@tanstack/react-table';

/**
 * Sorting and exporting a list the browser already holds in full while the table shows
 * one page of it (the report tables). Sorting the table itself would only reorder the
 * page on screen, so the whole list is sorted here before the page is cut from it.
 */

const isEmpty = (value: unknown): boolean => value === null || value === undefined || value === '';

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  // Text, with the numbers inside it in number order ("Week 9" before "Week 10") and case ignored.
  return String(a).localeCompare(String(b), 'en-US', { numeric: true, sensitivity: 'base' });
}

/**
 * `rows` ordered by the column the user sorted (the column id is the row's field name).
 * Rows with nothing in that column come last in both directions; equal rows keep their
 * order. With no sort the list is returned as it is.
 */
export function sortRows<T extends object>(rows: T[], sorting: SortingState | undefined): T[] {
  const first = sorting?.[0];
  if (!first) return rows;
  const valueOf = (row: T) => (row as Record<string, unknown>)[first.id];
  return [...rows].sort((left, right) => {
    const a = valueOf(left);
    const b = valueOf(right);
    if (isEmpty(a) || isEmpty(b)) return Number(isEmpty(a)) - Number(isEmpty(b));
    return first.desc ? compareValues(b, a) : compareValues(a, b);
  });
}

/** The rows of one page. */
export function pageOf<T>(rows: T[], pagination: { pageIndex: number; pageSize: number }): T[] {
  const start = pagination.pageIndex * pagination.pageSize;
  return rows.slice(start, start + pagination.pageSize);
}

/**
 * Every row for the "All pages" export: the whole sorted list, under the totals row when
 * the page on screen starts with one (the reports show it at the top of every page).
 */
export function allRowsForExport<T extends object>(pageRows: T[], sortedRows: T[]): T[] {
  const first = pageRows[0] as { _isTotalRow?: boolean } | undefined;
  return first?._isTotalRow ? [pageRows[0], ...sortedRows] : sortedRows;
}
