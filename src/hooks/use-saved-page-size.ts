import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { PaginationState } from '@tanstack/react-table';
import { usePreference } from '@/hooks/use-preference';
import { pageSizePreferenceKey, pageSizeToApply } from '@/lib/preferences';

/**
 * Saves a table's page size to the user's account, for a table that keeps its own
 * pagination state instead of using useTableState (which does the same itself).
 *
 * The saved size becomes the table's size when it is opened fresh; a size kept for
 * this browser tab (`keptForTab`: Back or refresh) wins. Returns the setter to use
 * in place of `setPagination`: it saves the size whenever the user picks a new one.
 */
export function useSavedPageSize(
  tableId: string,
  pagination: PaginationState,
  setPagination: Dispatch<SetStateAction<PaginationState>>,
  keptForTab: boolean,
): Dispatch<SetStateAction<PaginationState>> {
  const preference = usePreference<unknown>(pageSizePreferenceKey(tableId), null);
  const save = preference.save;
  const settled = useRef(keptForTab);
  const paginationRef = useRef(pagination);
  paginationRef.current = pagination;

  useEffect(() => {
    if (settled.current || preference.isLoading) return;
    settled.current = true;
    const pageSize = pageSizeToApply({ saved: preference.value, current: paginationRef.current.pageSize, keptForTab: false });
    if (pageSize !== null) setPagination({ pageIndex: 0, pageSize });
  }, [preference.isLoading, preference.value, setPagination]);

  return useCallback(
    (value: SetStateAction<PaginationState>) => {
      const current = paginationRef.current;
      const next = typeof value === 'function' ? value(current) : value;
      if (next.pageSize !== current.pageSize) {
        // The user picked a page size: it is theirs from now on, and no saved value replaces it.
        settled.current = true;
        save(next.pageSize).catch(() => {
          // Not saved (offline, or the server refused): the choice still applies in this tab.
        });
      }
      setPagination(value);
    },
    [save, setPagination],
  );
}
