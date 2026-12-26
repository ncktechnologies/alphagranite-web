import { describe, expect, it } from 'vitest';
import { chartData } from './chart-data';
import {
  calculationProblem, calculationSides, measureTitle, modeOf, newGroup, newKey, newMeasure, startSummary, unfinished, usableDefinition,
  withFunction, withoutUnknownColumns,
} from './summary';
import { templateGroups } from './templates';
import type { CatalogColumn, CatalogDataset, ColumnType, ReportDefinition, ReportTemplate, ResultColumn } from './types';

const column = (key: string, type: ColumnType, adds_up = false): CatalogColumn => ({ key, label: key, type, group: 'G', link: null, adds_up });
const dataset: CatalogDataset = {
  key: 'fabs', label: 'FABs', description: '', group: 'Work', default_columns: ['fab_id'], default_filters: [], period_column: null,
  columns: [column('fab_id', 'number'), column('account', 'choice'), column('shop_date', 'date'), column('sqft', 'number', true), column('revenue', 'money', true)],
};
const empty: ReportDefinition = {
  dataset: 'fabs', columns: [], filters: [], sort: null, group_by: [], measures: [], calculations: [], totals: false, chart: null,
};
const summary: ReportDefinition = {
  ...empty,
  group_by: [{ key: 'group_account', column: 'account', by: null }],
  measures: [newMeasure('sum', 'revenue', empty), newMeasure('sum', 'sqft', empty)],
  calculations: [{ key: 'calc_1', label: 'Per sq ft', left: 'value_sum_revenue', operator: 'divide', right: 'value_sum_sqft', format: 'money' }],
  chart: { type: 'bar', values: ['value_sum_revenue', 'calc_1'] },
  sort: { column: 'calc_1', direction: 'desc' },
};

describe('building a summary', () => {
  it('starts with a sensible group and a count', () => {
    const start = startSummary({ ...empty, columns: ['fab_id', 'account'] }, dataset);
    expect(start.group_by).toEqual([{ key: 'group_account', column: 'account', by: null }]);
    expect(start.measures).toMatchObject([{ key: 'value_count', function: 'count', column: null }]);
    expect(modeOf(start)).toBe('summary');
    expect(modeOf(empty)).toBe('list');
  });

  it('groups dates by month, and never repeats a key', () => {
    expect(newGroup(dataset.columns[2], empty).by).toBe('month');
    expect(newKey('value', 'sum_revenue', summary)).toBe('value_sum_revenue_2');
    expect(newKey('calc', 'Ünï côde!', empty)).toMatch(/^calc_[a-z0-9_]+$/);
  });

  it('keeps the column only when the new function can use it', () => {
    const count = newMeasure('count', 'account', empty);
    expect(withFunction(count, 'sum', dataset).column).toBe('sqft');
    expect(withFunction(count, 'count_distinct', dataset).column).toBe('account');
    expect(withFunction(newMeasure('sum', 'revenue', empty), 'avg', dataset).column).toBe('revenue');
    expect(measureTitle(newMeasure('min', 'shop_date', empty), dataset)).toBe('First shop_date');
    expect(measureTitle(newMeasure('count', null, empty), dataset)).toBe('Rows');
    const total = { ...dataset, columns: [{ ...column('total_sqft', 'number', true), label: 'Total sq ft' }] };
    expect(measureTitle(newMeasure('sum', 'total_sqft', empty), total)).toBe('Total sq ft');
  });

  it('sends everything of a finished report', () => {
    expect(usableDefinition(summary, dataset)).toEqual(summary);
    expect(unfinished(summary, dataset, 'summary')).toBeNull();
  });

  it('drops what depended on a removed figure', () => {
    const less = usableDefinition({ ...summary, measures: summary.measures.slice(0, 1) }, dataset);
    expect(less).toMatchObject({ calculations: [], sort: null, chart: { values: ['value_sum_revenue'] } });
    expect(usableDefinition({ ...summary, group_by: [] }, dataset).chart).toBeNull();
    expect(unfinished({ ...summary, measures: summary.measures.slice(0, 1) }, dataset, 'summary')).toMatch(/calculations/);
  });

  it('leaves out a figure whose condition is not filled in', () => {
    const where = { column: 'account', operator: 'in', value: null };
    const draft = { ...summary, calculations: [], measures: [{ ...summary.measures[0], where }, summary.measures[1]] };
    expect(usableDefinition(draft, dataset).measures.map((item) => item.key)).toEqual(['value_sum_sqft']);
    expect(unfinished(draft, dataset, 'summary')).toMatch(/Only count/);
  });

  it('sends only the parts of the chosen kind', () => {
    const list = usableDefinition({ ...summary, columns: ['fab_id'], calculations: [] }, dataset, 'list');
    expect(list).toMatchObject({ columns: ['fab_id'], group_by: [], measures: [], chart: null, sort: null });
  });

  it('takes out figures of columns the user has no access to', () => {
    const shared = { ...summary, measures: [...summary.measures, newMeasure('sum', 'secret', empty)] };
    const result = withoutUnknownColumns(shared, dataset);
    expect(result.removed).toBe(true);
    expect(result.definition.measures).toEqual(summary.measures);
    expect(withoutUnknownColumns(summary, dataset)).toEqual({ definition: summary, removed: false });
  });
});

describe('calculations', () => {
  it('offers the numbers of the report and earlier calculations', () => {
    expect(calculationSides(summary, dataset, 'summary', 0).map((side) => side.key)).toEqual(['value_sum_revenue', 'value_sum_sqft']);
    expect(calculationSides(summary, dataset, 'summary', 1).at(-1)).toEqual({ key: 'calc_1', label: 'Per sq ft' });
    expect(calculationSides(empty, dataset, 'list', 0).map((side) => side.key)).toEqual(['fab_id', 'sqft', 'revenue']);
  });

  it('is not finished without a name, two sides and a column', () => {
    const sides = calculationSides(summary, dataset, 'summary', 0);
    const [good] = summary.calculations;
    expect(calculationProblem(good, sides)).toBeNull();
    expect(calculationProblem({ ...good, label: ' ' }, sides)).toMatch(/name/);
    expect(calculationProblem({ ...good, right: NaN }, sides)).toMatch(/both/);
    expect(calculationProblem({ ...good, left: 1, right: 2 }, sides)).toMatch(/column/);
  });
});

describe('charts', () => {
  const columns: ResultColumn[] = [
    { key: 'group_month', label: 'Month', type: 'date', by: 'month', link: null },
    { key: 'group_account', label: 'Account', type: 'choice', link: null },
    { key: 'value_sum_revenue', label: 'Total revenue', type: 'money', link: null },
  ];
  const row = (month: string, account: string | null, revenue: number | null) => ({ group_month: month, group_account: account, value_sum_revenue: revenue });
  const month = { key: 'group_month', column: 'shop_date', by: 'month' as const };
  const definition: ReportDefinition = { ...summary, group_by: [month, summary.group_by[0]], chart: { type: 'stacked-bar', values: ['value_sum_revenue'] } };

  it('gives each value of the second group its own series', () => {
    const chart = chartData(definition, columns, [row('2026-01-01', 'A', 5), row('2026-01-01', null, 1), row('2026-02-01', 'A', 7)])!;
    expect(chart.categories).toEqual(['Jan 2026', 'Feb 2026']);
    expect(chart.series).toEqual([{ name: 'A', data: [5, 7] }, { name: 'Blank', data: [1, 0] }]);
    expect(chart.note).toBe('Total revenue. In dollars');
  });

  it('says when groups are left out or below zero', () => {
    const rows = Array.from({ length: 45 }, (_, index) => row(`${2000 + index}-01-01`, null, -index));
    const chart = chartData({ ...definition, group_by: [month] }, columns, rows)!;
    expect(chart.categories).toHaveLength(40);
    expect(chart.series[0].data).toHaveLength(40);
    expect(chart.note).toMatch(/first 40 of 45.*below zero/);
  });

  it('has nothing to draw when the figure is hidden from the reader', () => {
    expect(chartData(definition, columns.slice(0, 2), [])).toBeNull();
  });
});

it('finds starting points by any of their words', () => {
  const template = (key: string, report: string, name: string) => ({ key, report, name, description: '', path: '/x' }) as ReportTemplate;
  const templates = [template('a', 'Redo Report', 'Redos by month'), template('b', 'Cuts', 'Cuts'), template('c', 'Redo Report', 'Redos')];
  expect(templateGroups(templates).map((group) => [group.report, group.templates.length])).toEqual([['Redo Report', 2], ['Cuts', 1]]);
  expect(templateGroups(templates, 'month REDO')[0].templates.map((item) => item.key)).toEqual(['a']);
  expect(templateGroups(templates, 'nothing')).toEqual([]);
});
