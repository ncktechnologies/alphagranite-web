import { useEffect, useState } from 'react';
import type { ColumnPinningState, OnChangeFn } from '@tanstack/react-table';

const storageKey = (tableId: string) => `column-pinning-${tableId}`;

/** The stored pinning for a table, or the default when nothing valid is stored. */
export function readColumnPinning(tableId: string, defaultLeft: string[]): ColumnPinningState {
  const fallback = { left: defaultLeft, right: [] };
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(tableId)) ?? 'null');
    if (stored && Array.isArray(stored.left) && Array.isArray(stored.right)) return stored;
  } catch {
    // Storage unavailable or unreadable: use the default.
  }
  return fallback;
}

/**
 * Locked (pinned) columns for a wide table: the FAB columns start locked to the left so
 * they stay in view when scrolling right, and the user's Lock/Unlock choices from the
 * column menu are remembered on this computer. Pass the result to useReactTable as
 * `state.columnPinning` and `onColumnPinningChange`.
 */
export function useColumnPinning(tableId: string, defaultLeft: string[]) {
  const [columnPinning, setColumnPinning] = useState<ColumnPinningState>(() => readColumnPinning(tableId, defaultLeft));

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(tableId), JSON.stringify(columnPinning));
    } catch {
      // Storage unavailable: the choice lasts for this visit only.
    }
  }, [tableId, columnPinning]);

  return { columnPinning, onColumnPinningChange: setColumnPinning as OnChangeFn<ColumnPinningState> };
}
