import { describe, expect, it } from 'vitest';
import {
  columnGroups, csvFileName, describeFilter, errorText, filterProblem, formatValue, inputKind,
  newDefinition, newFilter, OPERATOR_LABELS, toggleColumn, withOperator,
} from './definition';
import { unfinished, usableDefinition, withoutUnknownColumns } from './summary';
import type { CatalogColumn, CatalogDataset, ColumnType, Period, ReportDefinition } from './types';

const column = (key: string, type: ColumnType, group = 'FAB'): CatalogColumn => ({ key, label: key, type, group, link: null, adds_up: false });
const dataset: CatalogDataset = {
  key: 'fabs', label: 'FABs', description: '', group: 'Work', default_filters: [], period_column: null, default_columns: ['fab_id', 'revenue', 'account'],
  columns: [column('fab_id', 'number'), column('account', 'choice', 'Job'), column('shop_date', 'date', 'Dates'), column('total_sqft', 'number')],
};
// The same lists as OPERATORS in the API's service.py.
const operators: Record<ColumnType, string[]> = {
  text: ['contains', 'not_contains', 'equals', 'starts_with', 'is_empty', 'is_not_empty'],
  choice: ['in', 'not_in', 'is_empty', 'is_not_empty'],
  number: ['equals', 'gte', 'lte', 'between', 'is_empty', 'is_not_empty'],
  money: ['equals', 'gte', 'lte', 'between', 'is_empty', 'is_not_empty'],
  percent: ['equals', 'gte', 'lte', 'between', 'is_empty', 'is_not_empty'],
  date: ['between', 'on', 'on_or_after', 'on_or_before', 'today', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year', 'last_year', 'last_days', 'next_days', 'is_empty', 'is_not_empty'],
  yes_no: ['is_yes', 'is_no'],
};
const definition = (change: Partial<ReportDefinition> = {}): ReportDefinition => ({ dataset: 'fabs', columns: ['fab_id', 'account'], filters: [], sort: null, group_by: [], measures: [], calculations: [], totals: false, chart: null, ...change });

describe('building a report', () => {
  it('starts with the default columns the user may see', () => {
    expect(newDefinition(dataset)).toEqual(definition());
  });

  it('adds columns at the end, and forgets the sort of a removed column', () => {
    const added = toggleColumn(definition({ sort: { column: 'account', direction: 'asc' } }), 'shop_date');
    expect(added.columns).toEqual(['fab_id', 'account', 'shop_date']);
    expect(toggleColumn(added, 'fab_id').sort).toEqual({ column: 'account', direction: 'asc' });
    expect(toggleColumn(added, 'account')).toMatchObject({ columns: ['fab_id', 'shop_date'], sort: null });
  });

  it('stops at 40 columns', () => {
    const full = definition({ columns: Array.from({ length: 40 }, (_, index) => `c${index}`) });
    expect(toggleColumn(full, 'more')).toBe(full);
  });

  it('groups columns in the order they come', () => {
    expect(columnGroups(dataset.columns).map(({ group, columns }) => [group, columns.length])).toEqual([['FAB', 2], ['Job', 1], ['Dates', 1]]);
  });

  it('takes out what the user has no access to when editing or copying', () => {
    const shared = definition({ columns: ['fab_id', 'revenue'], filters: [{ column: 'revenue', operator: 'gte', value: 1 }], sort: { column: 'revenue', direction: 'desc' } });
    expect(withoutUnknownColumns(shared, dataset)).toEqual({ definition: definition({ columns: ['fab_id'] }), removed: true });
    expect(withoutUnknownColumns(definition(), dataset).removed).toBe(false);
  });
});

describe('filters', () => {
  it('has words for every condition', () => {
    for (const operator of Object.values(operators).flat()) expect(OPERATOR_LABELS[operator]).toBeTruthy();
  });

  it('is not finished until it has what its condition needs', () => {
    const problem = (type: ColumnType, operator: string, value: never | unknown = null, value_to: unknown = null) =>
      filterProblem({ column: 'x', operator, value: value as string, value_to: value_to as string }, type);
    expect(problem('yes_no', 'is_yes')).toBeNull();
    expect(problem('date', 'this_week')).toBeNull();
    expect(problem('text', 'contains', '  ')).toBeTruthy();
    expect(problem('choice', 'in', [])).toBeTruthy();
    expect(problem('choice', 'in', ['A'])).toBeNull();
    expect(problem('number', 'equals', '0')).toBeNull();
    expect(problem('number', 'between', '9', '10')).toBeNull();
    expect(problem('number', 'between', '10', '9')).toMatch(/smaller/);
    expect(problem('date', 'between', '2026-01-05', '2026-01-04')).toMatch(/before/);
    expect(problem('date', 'last_days', '1.5')).toBeTruthy();
    expect(problem('date', 'last_days', '7')).toBeNull();
  });

  it('keeps the value when the new condition asks for the same thing', () => {
    const filter = { column: 'shop_date', operator: 'on', value: '2026-01-05', value_to: null };
    expect(withOperator(filter, 'date', 'on_or_after').value).toBe('2026-01-05');
    expect(withOperator(filter, 'date', 'between').value).toBe('2026-01-05');
    expect(withOperator(filter, 'date', 'last_days').value).toBeNull();
    expect(inputKind('choice', 'not_in')).toBe('choices');
  });

  it('sends finished filters only, with numbers as numbers', () => {
    const draft = definition({
      filters: [
        { column: 'total_sqft', operator: 'between', value: '10', value_to: '20.5' },
        { column: 'shop_date', operator: 'on', value: null },
        { column: 'account', operator: 'is_empty', value: ['left over'] },
      ],
    });
    expect(unfinished(draft, dataset, 'list')).toMatch(/filters/);
    expect(usableDefinition(draft, dataset).filters).toEqual([
      { column: 'total_sqft', operator: 'between', value: 10, value_to: 20.5 },
      { column: 'account', operator: 'is_empty', value: null, value_to: null },
    ]);
    expect(newFilter(dataset.columns[1], operators)).toEqual({ column: 'account', operator: 'in', value: null, value_to: null });
  });

  it('reads as a sentence', () => {
    const say = (type: ColumnType, operator: string, value: unknown = null, value_to: unknown = null, labels = {}) =>
      describeFilter({ column: 'x', operator, value: value as string, value_to: value_to as string }, { key: 'x', label: 'Field', type }, labels);
    expect(say('date', 'between', '2026-01-05', '2026-01-09')).toBe('Field is between Jan 05, 2026 and Jan 09, 2026');
    expect(say('date', 'last_days', 1)).toBe('Field is in the last 1 day');
    expect(say('choice', 'in', ['sales_ct', 'b', 'c', 'd'], null, { sales_ct: 'SCT' })).toBe('Field is one of SCT, b, c and 1 more');
    expect(say('money', 'gte', 1500)).toBe('Field is at least $1,500.00');
    expect(say('yes_no', 'is_no')).toBe('Field is no');
  });
});

describe('display', () => {
  it('formats each kind of value', () => {
    expect(formatValue({ key: 'shop_date', type: 'date' }, '2026-03-01')).toBe('Mar 01, 2026');
    expect(formatValue({ key: 'total_sqft', type: 'number' }, 1234.5)).toBe('1,234.5');
    expect(formatValue({ key: 'fab_id', type: 'number' }, 15961)).toBe('15961');
    expect(formatValue({ key: 'revenue', type: 'money' }, 0)).toBe('$0.00');
    expect(formatValue({ key: 'on_hold', type: 'yes_no' }, false)).toBe('No');
    expect(formatValue({ key: 'account', type: 'choice' }, null)).toBe('-');
    expect(formatValue({ key: 'gp_percent', type: 'percent' }, 41.256)).toBe('41.26%');
    expect(formatValue({ key: 'report_year', type: 'number' }, 2026)).toBe('2026');
    expect(formatValue({ key: 'value_count_fab_id', type: 'number' }, 2026)).toBe('2,026');
  });

  it('names the period of a grouped date', () => {
    const show = (by: Period) => formatValue({ key: 'group_date', type: 'date', by }, '2026-10-01');
    expect([show('day'), show('month'), show('quarter'), show('year')]).toEqual(['Oct 01, 2026', 'Oct 2026', 'Q4 2026', '2026']);
  });

  it("shows the API's words for an error", () => {
    expect(errorText({ data: { detail: { message: 'Not yours' } } }, 'x')).toBe('Not yours');
    expect(errorText({ data: { detail: [{ msg: 'Value error, Give the report a name' }] } }, 'x')).toBe('Give the report a name');
    expect(errorText(undefined, 'Try again')).toBe('Try again');
  });

  it('makes a file name', () => {
    expect(csvFileName('FABs / this week')).toBe('FABs-this-week.csv');
    expect(csvFileName('***')).toBe('custom-report.csv');
  });
});
