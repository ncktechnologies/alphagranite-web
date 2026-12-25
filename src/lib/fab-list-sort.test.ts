import { describe, expect, it } from 'vitest';
import {
  FAB_SORT_KEYS,
  JOB_STATUS_SORT_KEYS,
  VIEW_ALL_FABS_SORT_KEYS,
  fabListSort,
  fabListSortBy,
  stageCellText,
} from './fab-list-sort';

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

describe('fabListSort', () => {
  it('sorts a listed column over the whole list, in the direction chosen', () => {
    expect(fabListSort([{ id: 'job_no', desc: true }], VIEW_ALL_FABS_SORT_KEYS, 'fab_id_desc')).toEqual({
      sort_by: 'job_no',
      sort_dir: 'desc',
    });
    expect(fabListSort([{ id: 'sct_completed', desc: false }], VIEW_ALL_FABS_SORT_KEYS, 'fab_id_desc')).toEqual({
      sort_by: 'sct_completed_date',
      sort_dir: 'asc',
    });
  });

  it('keeps ON HOLD grouped first or last across every page', () => {
    expect(fabListSort([{ id: 'on_hold', desc: true }], VIEW_ALL_FABS_SORT_KEYS, 'fab_id_desc')).toEqual({ sort_by: 'on_hold_first' });
    expect(fabListSort([{ id: 'on_hold', desc: false }], VIEW_ALL_FABS_SORT_KEYS, 'fab_id_desc')).toEqual({ sort_by: 'on_hold_last' });
  });

  it('falls back to the page default, or the stage order when there is none', () => {
    expect(fabListSort([], VIEW_ALL_FABS_SORT_KEYS, 'fab_id_desc')).toEqual({ sort_by: 'fab_id_desc' });
    expect(fabListSort(undefined, FAB_SORT_KEYS)).toEqual({});
    // a column the server cannot sort never reaches the request
    expect(fabListSort([{ id: 'fab_info', desc: true }], FAB_SORT_KEYS, 'job_number_desc')).toEqual({ sort_by: 'job_number_desc' });
  });

  it('only View All Fabs sorts by its SCT COMPLETED date', () => {
    expect(fabListSort([{ id: 'sct_completed', desc: true }], FAB_SORT_KEYS)).toEqual({});
  });
});

describe('Job Status', () => {
  it('keeps the highest job number first until a column is sorted', () => {
    expect(fabListSort([], JOB_STATUS_SORT_KEYS, 'job_number_desc')).toEqual({ sort_by: 'job_number_desc' });
    expect(fabListSort([{ id: 'install_date', desc: true }], JOB_STATUS_SORT_KEYS, 'job_number_desc')).toEqual({
      sort_by: 'install_end_date',
      sort_dir: 'desc',
    });
    expect(fabListSort([{ id: 'pieces', desc: false }], JOB_STATUS_SORT_KEYS, 'job_number_desc')).toEqual({
      sort_by: 'no_of_pieces',
      sort_dir: 'asc',
    });
    // worked out from the shop plans after loading, so the server cannot sort it
    expect(fabListSort([{ id: 'percent_complete', desc: true }], JOB_STATUS_SORT_KEYS, 'job_number_desc')).toEqual({
      sort_by: 'job_number_desc',
    });
  });

  it('exports a stage column the way the cell reads', () => {
    const formatDate = (date: string) => `on ${date}`;
    expect(stageCellText(false, '2026-01-05', formatDate)).toBe('Not Needed');
    expect(stageCellText(true, '2026-01-05', formatDate)).toBe('on 2026-01-05');
    expect(stageCellText(true, null, formatDate)).toBe('\u2014');
    expect(stageCellText(true, undefined, formatDate)).toBe('\u2014');
  });
});
