import type { SortingState } from '@tanstack/react-table';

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
