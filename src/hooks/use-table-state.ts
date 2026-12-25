import { useState, useEffect, useCallback, useRef } from 'react';
import { PaginationState, SortingState } from '@tanstack/react-table';
import { DateRange } from 'react-day-picker';
import { usePreference } from '@/hooks/use-preference';
import { pageSizePreferenceKey, parsePageSizePreference } from '@/lib/preferences';

export interface TableState {
  pagination: PaginationState;
  sorting: SortingState;
  searchQuery: string;
  searchType?: 'fab_id' | 'job_number' | 'job_name' | 'account_name';
  dateFilter: string;
  fabTypeFilter: string;
  scheduleFilter?: string;
  salesPersonFilter?: string;
  currentStageFilter?: string;
  installStatusFilter?: string;
  dateRange?: DateRange;
}

export interface UseTableStateOptions {
  /** Unique identifier for this table instance (e.g., "final-programming-table", "job-table-sales") */
  tableId: string;
  /** Default pagination state */
  defaultPagination?: PaginationState;
  /** Default date filter */
  defaultDateFilter?: string;
  /** Default schedule filter */
  defaultScheduleFilter?: string;
  /** Default install status filter ('all' | 'complete' | 'incomplete') */
  defaultInstallStatusFilter?: string;
  /** Enable localStorage persistence */
  persistState?: boolean;
  /** 'session' keeps state only for this browser tab, so Back restores it without it sticking forever */
  persistIn?: 'local' | 'session';
}

// Session-kept filters (persistIn: 'session') last for the browser tab: Back and a refresh
// both return to them, and a new tab starts fresh.

// A search stays in its box until the user clears it, even after navigating away
// and back. It is kept apart from the other table state (per tab, in sessionStorage)
// so it survives on tables that persist nothing else and is not dropped on reload.
type StoredSearch = Pick<TableState, 'searchQuery' | 'searchType'>;
const searchStorageKey = (tableId: string) => `table-search-${tableId}`;

export function readStoredSearch(tableId: string): Partial<StoredSearch> {
  try {
    const stored = sessionStorage.getItem(searchStorageKey(tableId));
    return stored ? (JSON.parse(stored) as StoredSearch) : {};
  } catch {
    return {};
  }
}

export function writeStoredSearch(tableId: string, search: StoredSearch) {
  try {
    if (search.searchQuery) {
      sessionStorage.setItem(searchStorageKey(tableId), JSON.stringify(search));
    } else {
      sessionStorage.removeItem(searchStorageKey(tableId));
    }
  } catch {
    // Storage unavailable (private mode / quota); search still works in memory.
  }
}

const tableStateStorageKey = (tableId: string) => `table-state-${tableId}`;

/**
 * True when this table already has filters and a page kept on this computer (or, for
 * `session`, in this tab). That state wins over a saved preference: Back and refresh
 * return to what was on screen, and a saved default only fills in a fresh visit.
 */
export function hasStoredTableState(tableId: string, persistIn: 'local' | 'session' = 'local'): boolean {
  try {
    const storage = persistIn === 'session' ? sessionStorage : localStorage;
    return storage.getItem(tableStateStorageKey(tableId)) !== null;
  } catch {
    return false;
  }
}

const DEFAULT_PAGINATION: PaginationState = {
  pageIndex: 0,
  pageSize: 25,
};

/**
 * Custom hook for managing table state with localStorage persistence
 * Each table instance maintains its own independent state
 */
export function useTableState(options: UseTableStateOptions) {
  const {
    tableId,
    defaultPagination = DEFAULT_PAGINATION,
    defaultDateFilter = 'all',
    defaultScheduleFilter = 'all',
    defaultInstallStatusFilter = 'all',
    persistState = true,
    persistIn = 'local',
  } = options;

  const STORAGE_KEY = tableStateStorageKey(tableId);
  const getStorage = () => (persistIn === 'session' ? sessionStorage : localStorage);

  const getInitialState = (): TableState => {
    const base = getBaseInitialState();
    if (typeof window === 'undefined') return base;
    const search = readStoredSearch(tableId);
    return {
      ...base,
      searchQuery: search.searchQuery ?? base.searchQuery,
      searchType: search.searchType ?? base.searchType,
    };
  };

  // Load initial state from localStorage if persistence is enabled
  const getBaseInitialState = (): TableState => {
    if (persistState && typeof window !== 'undefined') {
      try {
        const stored = getStorage().getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          return {
            ...parsed,
            // Parse dateRange if it exists
            dateRange: parsed.dateRange
              ? {
                  from: parsed.dateRange.from ? new Date(parsed.dateRange.from) : undefined,
                  to: parsed.dateRange.to ? new Date(parsed.dateRange.to) : undefined,
                }
              : undefined,
          };
        }
      } catch (error) {
        console.error(`Failed to load table state for ${tableId}:`, error);
      }
    }

    return {
      pagination: defaultPagination,
      sorting: [],
      searchQuery: '',
      searchType: 'fab_id' as const,
      dateFilter: defaultDateFilter,
      fabTypeFilter: 'all',
      scheduleFilter: defaultScheduleFilter,
      salesPersonFilter: 'all',
      currentStageFilter: 'all',
      installStatusFilter: defaultInstallStatusFilter,
      dateRange: undefined,
    };
  };

  // Read before the state below is first written back to storage.
  const [hadStoredState] = useState(() => persistState && hasStoredTableState(tableId, persistIn));
  const [state, setState] = useState<TableState>(getInitialState);

  // The page size the user last chose for this table is saved to their account, so it
  // is their default on any computer. State already kept here (above) still wins.
  const pageSizePreference = usePreference<unknown>(pageSizePreferenceKey(tableId), null);
  const savedPageSize = parsePageSizePreference(pageSizePreference.value);
  const savePageSize = pageSizePreference.save;
  const pageSizeSettled = useRef(hadStoredState);
  const paginationRef = useRef(state.pagination);
  paginationRef.current = state.pagination;

  useEffect(() => {
    if (pageSizeSettled.current || pageSizePreference.isLoading) return;
    pageSizeSettled.current = true;
    if (savedPageSize === null) return;
    setState((prev) =>
      prev.pagination.pageSize === savedPageSize
        ? prev
        : { ...prev, pagination: { pageIndex: 0, pageSize: savedPageSize } },
    );
  }, [pageSizePreference.isLoading, savedPageSize]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    writeStoredSearch(tableId, { searchQuery: state.searchQuery, searchType: state.searchType });
  }, [tableId, state.searchQuery, state.searchType]);

  // Persist state to localStorage whenever it changes
  useEffect(() => {
    if (persistState && typeof window !== 'undefined') {
      try {
        const stateToStore = {
          ...state,
          // Serialize dateRange for storage
          dateRange: state.dateRange
            ? {
                from: state.dateRange.from?.toISOString(),
                to: state.dateRange.to?.toISOString(),
              }
            : undefined,
        };
        getStorage().setItem(STORAGE_KEY, JSON.stringify(stateToStore));
      } catch (error) {
        console.error(`Failed to save table state for ${tableId}:`, error);
      }
    }
  }, [state, persistState, STORAGE_KEY, tableId]);

  // Individual setters for better TypeScript support
  const setPagination = useCallback((value: PaginationState | ((prev: PaginationState) => PaginationState)) => {
    const current = paginationRef.current;
    const next = typeof value === 'function' ? value(current) : value;
    if (next.pageSize !== current.pageSize) {
      // The user picked a page size: it is theirs from now on, and no saved value replaces it.
      pageSizeSettled.current = true;
      savePageSize(next.pageSize).catch(() => {
        // Not saved (offline, or the server refused): the choice still applies on this computer.
      });
    }
    setState((prev) => ({
      ...prev,
      pagination: typeof value === 'function' ? value(prev.pagination) : value,
    }));
  }, [savePageSize]);

  const setSorting = useCallback((value: SortingState | ((prev: SortingState) => SortingState)) => {
    setState((prev) => ({
      ...prev,
      sorting: typeof value === 'function' ? value(prev.sorting) : value,
    }));
  }, []);

  const setSearchQuery = useCallback((value: string) => {
    setState((prev) => ({
      ...prev,
      searchQuery: value,
      // Reset to first page when searching
      pagination: { ...prev.pagination, pageIndex: 0 },
    }));
  }, []);

  const setSearchType = useCallback((value: 'fab_id' | 'job_number' | 'job_name') => {
    setState((prev) => ({
      ...prev,
      searchType: value,
    }));
  }, []);

  const setDateFilter = useCallback((value: string) => {
    setState((prev) => ({
      ...prev,
      dateFilter: value,
      // Reset to first page when changing filter
      pagination: { ...prev.pagination, pageIndex: 0 },
    }));
  }, []);

  const setFabTypeFilter = useCallback((value: string) => {
    setState((prev) => ({
      ...prev,
      fabTypeFilter: value,
      // Reset to first page when changing filter
      pagination: { ...prev.pagination, pageIndex: 0 },
    }));
  }, []);

  const setScheduleFilter = useCallback((value: string) => {
    setState((prev) => ({
      ...prev,
      scheduleFilter: value,
      // Reset to first page when changing filter
      pagination: { ...prev.pagination, pageIndex: 0 },
    }));
  }, []);

  const setSalesPersonFilter = useCallback((value: string) => {
    setState((prev) => ({
      ...prev,
      salesPersonFilter: value,
      // Reset to first page when changing filter
      pagination: { ...prev.pagination, pageIndex: 0 },
    }));
  }, []);

  const setCurrentStageFilter = useCallback((value: string) => {
    setState((prev) => ({
      ...prev,
      currentStageFilter: value,
      pagination: { ...prev.pagination, pageIndex: 0 },
    }));
  }, []);

  const setInstallStatusFilter = useCallback((value: string) => {
    setState((prev) => ({
      ...prev,
      installStatusFilter: value,
      pagination: { ...prev.pagination, pageIndex: 0 },
    }));
  }, []);

  const setDateRange = useCallback((value: DateRange | undefined) => {
    setState((prev) => ({
      ...prev,
      dateRange: value,
      // Reset to first page when changing date range
      pagination: { ...prev.pagination, pageIndex: 0 },
    }));
  }, []);

  // Reset all state
  const resetState = useCallback(() => {
    const freshState: TableState = {
      pagination: defaultPagination,
      sorting: [],
      searchQuery: '',
      searchType: 'fab_id' as const,
      dateFilter: defaultDateFilter,
      fabTypeFilter: 'all',
      scheduleFilter: defaultScheduleFilter,
      currentStageFilter: 'all',
      installStatusFilter: defaultInstallStatusFilter,
      dateRange: undefined,
    };
    setState(freshState);
  }, [defaultPagination, defaultDateFilter, defaultScheduleFilter, defaultInstallStatusFilter]);

  // Clear stored state from localStorage
  const clearStoredState = useCallback(() => {
    if (typeof window !== 'undefined') {
      getStorage().removeItem(STORAGE_KEY);
    }
  }, [STORAGE_KEY, persistIn]);

  return {
    // State values
    pagination: state.pagination,
    sorting: state.sorting,
    searchQuery: state.searchQuery,
    searchType: state.searchType,
    dateFilter: state.dateFilter,
    fabTypeFilter: state.fabTypeFilter,
    scheduleFilter: state.scheduleFilter,
    salesPersonFilter: state.salesPersonFilter,
    currentStageFilter: state.currentStageFilter,
    installStatusFilter: state.installStatusFilter,
    dateRange: state.dateRange,

    // Setters
    setPagination,
    setSorting,
    setSearchQuery,
    setSearchType,
    setDateFilter,
    setFabTypeFilter,
    setScheduleFilter,
    setSalesPersonFilter,
    setCurrentStageFilter,
    setInstallStatusFilter,
    setDateRange,

    // Utility functions
    resetState,
    clearStoredState,
  };
}
