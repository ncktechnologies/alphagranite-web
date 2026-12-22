import { describe, expect, it } from 'vitest';
import { fabListSortBy } from './fab-list-sort';

describe('fabListSortBy', () => {
  it('sorts ON HOLD on the server, on-hold FABs first when descending', () => {
    expect(fabListSortBy([{ id: 'on_hold', desc: true }])).toBe('on_hold_first');
    expect(fabListSortBy([{ id: 'on_hold', desc: false }])).toBe('on_hold_last');
  });

  it('keeps newest FABs first otherwise', () => {
    expect(fabListSortBy([])).toBe('fab_id_desc');
    expect(fabListSortBy(undefined)).toBe('fab_id_desc');
    expect(fabListSortBy([{ id: 'fab_id', desc: false }])).toBe('fab_id_desc');
  });
});
