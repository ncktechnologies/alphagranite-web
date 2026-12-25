import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hasStoredTableState, readStoredSearch, writeStoredSearch } from './use-table-state';

// Vitest runs in node here: give the hook's helpers a sessionStorage to work with.
class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string) { return this.items.has(key) ? this.items.get(key)! : null; }
  setItem(key: string, value: string) { this.items.set(key, String(value)); }
  removeItem(key: string) { this.items.delete(key); }
  clear() { this.items.clear(); }
  key(i: number) { return [...this.items.keys()][i] ?? null; }
  get length() { return this.items.size; }
}

describe('stored table search (P1-11)', () => {
  const scope = globalThis as unknown as { sessionStorage?: Storage };
  beforeEach(() => { scope.sessionStorage = new MemoryStorage() as unknown as Storage; });
  afterEach(() => { delete scope.sessionStorage; });

  it('keeps a search so Back restores it', () => {
    writeStoredSearch('shop-cut-list-table', { searchQuery: '16132', searchType: 'fab_id' });
    expect(readStoredSearch('shop-cut-list-table')).toEqual({ searchQuery: '16132', searchType: 'fab_id' });
  });

  it('clearing removes the stored search and it stays empty', () => {
    writeStoredSearch('shop-cut-list-table', { searchQuery: '16132', searchType: 'fab_id' });
    writeStoredSearch('shop-cut-list-table', { searchQuery: '', searchType: 'fab_id' });
    expect(sessionStorage.getItem('table-search-shop-cut-list-table')).toBeNull();
    expect(readStoredSearch('shop-cut-list-table').searchQuery).toBeUndefined();
    // Reading again (e.g. after navigating away and back) doesn't bring the old text back.
    expect(readStoredSearch('shop-cut-list-table')).toEqual({});
  });

  it('keeps each table separate', () => {
    writeStoredSearch('a', { searchQuery: '1', searchType: 'fab_id' });
    writeStoredSearch('b', { searchQuery: '', searchType: 'fab_id' });
    expect(readStoredSearch('a').searchQuery).toBe('1');
    expect(readStoredSearch('b')).toEqual({});
  });
});

describe('state kept for this tab wins over a saved preference (M1 T5)', () => {
  const scope = globalThis as unknown as { sessionStorage?: Storage; localStorage?: Storage };
  beforeEach(() => {
    scope.sessionStorage = new MemoryStorage() as unknown as Storage;
    scope.localStorage = new MemoryStorage() as unknown as Storage;
  });
  afterEach(() => {
    delete scope.sessionStorage;
    delete scope.localStorage;
  });

  it('a fresh visit has nothing kept, so the saved default applies', () => {
    expect(hasStoredTableState('sct-table', 'session')).toBe(false);
    expect(hasStoredTableState('sct-table')).toBe(false);
  });

  it('finds the state kept by a previous look at the table', () => {
    sessionStorage.setItem('table-state-sct-table', JSON.stringify({ salesPersonFilter: 'all' }));
    expect(hasStoredTableState('sct-table', 'session')).toBe(true);
    // Session and local storage are separate, as are other tables.
    expect(hasStoredTableState('sct-table', 'local')).toBe(false);
    expect(hasStoredTableState('revision-table', 'session')).toBe(false);
  });

  it('a search kept on its own does not count as table state', () => {
    writeStoredSearch('sct-table', { searchQuery: '16132', searchType: 'fab_id' });
    expect(hasStoredTableState('sct-table', 'session')).toBe(false);
  });

  it('copes with storage being unavailable', () => {
    delete scope.sessionStorage;
    expect(hasStoredTableState('sct-table', 'session')).toBe(false);
  });
});
