import type { SortingState } from '@tanstack/react-table';
import { serverSortParams, type ServerSortParams, type SortKeys } from './table-export';

export type FabListSortBy = 'fab_id_desc' | 'on_hold_first' | 'on_hold_last';

/**
 * The server-side order for View All Fabs. Sorting by ON HOLD has to happen on the server
 * so on-hold FABs group first (or last) across every page, not just the one on screen;
 * any other column keeps the newest-FAB-first pages and sorts within the page.
 */
export function fabListSortBy(sorting: SortingState | undefined): FabListSortBy {
  const first = sorting?.[0];
  if (first?.id === 'on_hold') return first.desc ? 'on_hold_first' : 'on_hold_last';
  return 'fab_id_desc';
}

/**
 * Columns of the FAB tables the server can sort over the whole list (GET /fabs sort_by).
 * A column that is not listed here has its sort control turned off, because sorting it
 * in the browser would only reorder the page on screen.
 */
export const FAB_SORT_KEYS: SortKeys = {
  fab_type: 'fab_type',
  fab_id: 'fab_id',
  job_no: 'job_no',
  job_name: 'job_name',
  acct_name: 'acct_name',
  sales_person_name: 'sales_person_name',
  no_of_pieces: 'no_of_pieces',
  total_sq_ft: 'total_sq_ft',
  current_stage: 'current_stage',
  on_hold: 'on_hold',
};

/** View All Fabs also sorts its SCT COMPLETED date. */
export const VIEW_ALL_FABS_SORT_KEYS: SortKeys = { ...FAB_SORT_KEYS, sct_completed: 'sct_completed_date' };

/**
 * The sort to request for a FAB list. ON HOLD keeps its grouped order (on-hold FABs
 * first or last, newest first inside each group); any other sortable column sorts the
 * whole list; with no sort the list keeps `defaultSortBy` (or the stage's own order).
 */
export function fabListSort(
  sorting: SortingState | undefined,
  sortKeys: SortKeys = FAB_SORT_KEYS,
  defaultSortBy?: string,
): ServerSortParams {
  const first = sorting?.[0];
  if (first?.id === 'on_hold') return { sort_by: first.desc ? 'on_hold_first' : 'on_hold_last' };
  const requested = serverSortParams(sorting, sortKeys);
  if (requested.sort_by) return requested;
  return defaultSortBy ? { sort_by: defaultSortBy } : {};
}

/** Job Status columns the server sorts over the whole list. */
export const JOB_STATUS_SORT_KEYS: SortKeys = {
  fab_type: 'fab_type',
  fab_id: 'fab_id',
  job_no: 'job_no',
  sales_person_name: 'sales_person_name',
  pieces: 'no_of_pieces',
  total_sq_ft: 'total_sq_ft',
  revenue: 'revenue',
  cost_of_stone: 'cost_of_stone',
  been_revised: 'revised',
  shop_date: 'shop_date_schedule',
  shop_completion_date: 'shop_est_completion_date',
  install_date: 'install_end_date',
};

/** What a Job Status stage column shows: "Not Needed", the completion date, or a dash while open. */
export function stageCellText(needed: boolean, date: string | null | undefined, formatDate: (date: string) => string): string {
  if (!needed) return 'Not Needed';
  return date ? formatDate(date) : '\u2014';
}
