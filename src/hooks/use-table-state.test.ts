import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readStoredSearch, writeStoredSearch } from './use-table-state';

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
