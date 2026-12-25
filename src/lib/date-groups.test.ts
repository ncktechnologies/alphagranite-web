import { describe, expect, it } from 'vitest';
import {
  dateGroupLabel,
  groupCountLabel,
  groupLabelSpan,
  groupRowsByDate,
  groupRowsByMonth,
  INVALID_DATE_GROUP,
  NO_DATE_GROUP,
  sumColumns,
} from './date-groups';

interface Item {
  id: number;
  date: string | null;
  sqft?: number | string;
}

const key = (item: Item) => {
  if (!item.date) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : '';
};

describe('groupRowsByDate', () => {
  it('keeps one group per date, in the order the rows arrive', () => {
    const rows: Item[] = [
      { id: 1, date: '2026-03-02' },
      { id: 2, date: '2026-03-01' },
      { id: 3, date: '2026-03-02' },
    ];
    const groups = groupRowsByDate(rows, key);
    expect(groups.map((g) => g.key)).toEqual(['2026-03-02', '2026-03-01']);
    expect(groups[0].rows.map((r) => r.id)).toEqual([1, 3]);
  });

  it('files rows with no date or an unreadable date in their own groups', () => {
    const groups = groupRowsByDate(
      [
        { id: 1, date: null },
        { id: 2, date: 'soon' },
        { id: 3, date: '2026-03-01' },
      ],
      key,
    );
    expect(groups.map((g) => g.key)).toEqual([NO_DATE_GROUP, INVALID_DATE_GROUP, '2026-03-01']);
  });

  it('treats a key function that throws as an unreadable date', () => {
    const groups = groupRowsByDate([{ id: 1, date: 'x' }], () => {
      throw new Error('bad date');
    });
    expect(groups).toEqual([{ key: INVALID_DATE_GROUP, rows: [{ id: 1, date: 'x' }] }]);
  });

  it('returns nothing for an empty table', () => {
    expect(groupRowsByDate([], key)).toEqual([]);
  });
});

describe('groupRowsByMonth', () => {
  it('nests dates under their month', () => {
    const months = groupRowsByMonth(
      [
        { id: 1, date: '2026-03-02' },
        { id: 2, date: '2026-04-10' },
        { id: 3, date: '2026-03-15' },
        { id: 4, date: null },
      ],
      key,
    );
    expect(months.map((m) => m.key)).toEqual(['March 2026', 'April 2026', NO_DATE_GROUP]);
    expect(months[0].dates.map((d) => d.key)).toEqual(['2026-03-02', '2026-03-15']);
    expect(months[0].rows.map((r) => r.id)).toEqual([1, 3]);
    expect(months[2].dates).toEqual([{ key: NO_DATE_GROUP, rows: [{ id: 4, date: null }] }]);
  });

  it('keeps every row exactly once', () => {
    const rows: Item[] = [
      { id: 1, date: '2026-03-02' },
      { id: 2, date: 'soon' },
      { id: 3, date: '2026-13-45' },
      { id: 4, date: null },
    ];
    const months = groupRowsByMonth(rows, key);
    const ids = months.flatMap((m) => m.dates.flatMap((d) => d.rows.map((r) => r.id)));
    expect(ids.sort()).toEqual([1, 2, 3, 4]);
    expect(months.find((m) => m.key === INVALID_DATE_GROUP)?.rows.map((r) => r.id)).toEqual([2, 3]);
  });
});

describe('sumColumns', () => {
  it('adds numbers and numeric text, and ignores the rest', () => {
    const rows: Item[] = [
      { id: 1, date: null, sqft: 10.5 },
      { id: 2, date: null, sqft: '4.5' },
      { id: 3, date: null, sqft: '-' },
      { id: 4, date: null },
    ];
    const totals = sumColumns(rows, ['sqft', 'missing'], (row, id) => (row as never)[id]);
    expect(totals).toEqual({ sqft: 15, missing: 0 });
  });
});

describe('groupLabelSpan', () => {
  it('covers the columns before the first total', () => {
    expect(groupLabelSpan(['actions', 'fab_id', 'job', 'total_sq_ft', 'gp'], ['total_sq_ft', 'gp'])).toBe(3);
  });

  it('runs the full width when no total column is in view', () => {
    expect(groupLabelSpan(['actions', 'fab_id', 'job'], ['total_sq_ft'])).toBe(3);
  });

  it('always leaves room for the label', () => {
    expect(groupLabelSpan(['total_sq_ft', 'gp'], ['total_sq_ft', 'gp'])).toBe(1);
    expect(groupLabelSpan([], ['gp'])).toBe(1);
  });
});

describe('labels', () => {
  it('counts in plain words', () => {
    expect(groupCountLabel(1, ['FAB', 'FABs'])).toBe('1 FAB');
    expect(groupCountLabel(5, ['FAB', 'FABs'])).toBe('5 FABs');
    expect(groupCountLabel(0)).toBe('0 rows');
  });

  it('formats a date key and leaves bucket names alone', () => {
    const us = (date: Date) => `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
    expect(dateGroupLabel('2026-03-02', us)).toBe('3/2/2026');
    expect(dateGroupLabel(NO_DATE_GROUP, us)).toBe(NO_DATE_GROUP);
  });
});
