/** Groups, figures, calculations and charts of a report, kept apart from the screen. */
import { filterProblem, usableFilter } from './definition';
import type {
  CalculationOperator, CatalogColumn, CatalogDataset, MeasureFunction, Period, ReportCalculation, ReportDefinition, ReportGroup, ReportMeasure,
} from './types';

export type ReportMode = 'list' | 'summary';

export const MAX_GROUPS = 4;
export const MAX_MEASURES = 20;
export const MAX_CALCULATIONS = 10;
export const MAX_CHART_VALUES = 4;

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Each day' },
  { value: 'week', label: 'Each week' },
  { value: 'month', label: 'Each month' },
  { value: 'quarter', label: 'Each quarter' },
  { value: 'year', label: 'Each year' },
];

export const FUNCTIONS: { value: MeasureFunction; label: string }[] = [
  { value: 'count', label: 'Count' },
  { value: 'count_distinct', label: 'Count of different values' },
  { value: 'sum', label: 'Total' },
  { value: 'avg', label: 'Average' },
  { value: 'min', label: 'Lowest or first' },
  { value: 'max', label: 'Highest or last' },
];

export const CALCULATION_OPERATORS: { value: CalculationOperator; label: string }[] = [
  { value: 'divide', label: '÷ divided by' },
  { value: 'percent', label: '% as a percent of' },
  { value: 'multiply', label: '× times' },
  { value: 'add', label: '+ plus' },
  { value: 'subtract', label: '− minus' },
];

const PERIOD_TITLES: Record<Period, string> = { day: 'Day', week: 'Week starting', month: 'Month', quarter: 'Quarter', year: 'Year' };
const TITLES: Record<MeasureFunction, string> = {
  count: 'Rows with', count_distinct: 'Different values of', sum: 'Total', avg: 'Average', min: 'Lowest', max: 'Highest',
};

const byKey = (dataset: CatalogDataset, key: string | null) => dataset.columns.find((column) => column.key === key);
const isNumeric = (column: CatalogColumn) => ['number', 'money', 'percent'].includes(column.type);

export const modeOf = (definition: ReportDefinition): ReportMode =>
  definition.group_by.length || definition.measures.length ? 'summary' : 'list';

/** Columns a function can be worked out from. */
export function columnsFor(dataset: CatalogDataset, name: MeasureFunction): CatalogColumn[] {
  if (name === 'count' || name === 'count_distinct') return dataset.columns;
  const dates = name === 'min' || name === 'max';
  return dataset.columns.filter((column) => isNumeric(column) || (dates && column.type === 'date'));
}

export const groupTitle = (group: ReportGroup, dataset: CatalogDataset): string => {
  const label = byKey(dataset, group.column)?.label ?? group.column;
  return group.by ? `${PERIOD_TITLES[group.by]} (${label})` : label;
};

/** The heading a figure gets when it isn't given a name; the API uses the same words. */
export function measureTitle(measure: ReportMeasure, dataset: CatalogDataset): string {
  if (measure.label?.trim()) return measure.label.trim();
  const column = byKey(dataset, measure.column);
  if (!column) return 'Rows';
  if (measure.function === 'sum' && /^total /i.test(column.label)) return column.label; // not "Total Total sq ft"
  const date = column.type === 'date' ? { min: 'First', max: 'Last' }[measure.function as 'min' | 'max'] : undefined;
  return `${date ?? TITLES[measure.function]} ${column.label}`;
}

/** A key nothing else in the report uses. */
export function newKey(prefix: 'group' | 'value' | 'calc', name: string, definition: ReportDefinition): string {
  const used = new Set([...definition.group_by, ...definition.measures, ...definition.calculations].map((item) => item.key));
  const base = `${prefix}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24) || 'x'}`;
  let key = base;
  for (let number = 2; used.has(key); number += 1) key = `${base}_${number}`;
  return key;
}

export function newGroup(column: CatalogColumn, definition: ReportDefinition): ReportGroup {
  return { key: newKey('group', column.key, definition), column: column.key, by: column.type === 'date' ? 'month' : null };
}

export function newMeasure(name: MeasureFunction, column: string | null, definition: ReportDefinition): ReportMeasure {
  return { key: newKey('value', column ? `${name}_${column}` : name, definition), function: name, column, where: null, label: null };
}

/** The figure with another function; the column stays when the new function can use it. */
export function withFunction(measure: ReportMeasure, name: MeasureFunction, dataset: CatalogDataset): ReportMeasure {
  const allowed = columnsFor(dataset, name);
  const keeps = measure.column !== null && allowed.some((column) => column.key === measure.column);
  const first = name === 'count' ? null : ((name === 'count_distinct' ? allowed[0] : (allowed.find((column) => column.adds_up) ?? allowed[0]))?.key ?? null);
  return { ...measure, function: name, column: keeps ? measure.column : first };
}

/** What a summary starts with: the first column that makes sensible groups, and a count. */
export function startSummary(definition: ReportDefinition, dataset: CatalogDataset): ReportDefinition {
  const shown = [...definition.columns.flatMap((key) => byKey(dataset, key) ?? []), ...dataset.columns];
  const column = shown.find((item) => item.type === 'choice') ?? shown.find((item) => item.type === 'date') ?? shown[0];
  const empty = { ...definition, group_by: [], measures: [], calculations: [], sort: null, chart: null };
  return { ...empty, group_by: [newGroup(column, empty)], measures: [newMeasure('count', null, empty)], totals: true };
}

export interface Side {
  key: string;
  label: string;
}

/** The numbers a calculation can use: the summary's figures or the data's number columns, and
 * the calculations before it. */
export function calculationSides(definition: ReportDefinition, dataset: CatalogDataset, mode: ReportMode, before: number): Side[] {
  const earlier = definition.calculations.slice(0, before).map(({ key, label }) => ({ key, label: label || 'Calculation' }));
  if (mode === 'list') return [...dataset.columns.filter(isNumeric).map(({ key, label }) => ({ key, label })), ...earlier];
  const figures = definition.measures.filter((measure) => {
    const type = byKey(dataset, measure.column)?.type;
    return !(type === 'date' && (measure.function === 'min' || measure.function === 'max'));
  });
  return [...figures.map((measure) => ({ key: measure.key, label: measureTitle(measure, dataset) })), ...earlier];
}

export function calculationProblem(calculation: ReportCalculation, sides: Side[]): string | null {
  const known = (side: string | number) => (typeof side === 'number' ? Number.isFinite(side) : sides.some((item) => item.key === side));
  if (!calculation.label.trim()) return 'Give it a name';
  if (!known(calculation.left) || !known(calculation.right)) return 'Choose both sides';
  if (typeof calculation.left === 'number' && typeof calculation.right === 'number') return 'Use at least one column';
  return null;
}

const whereProblem = (measure: ReportMeasure, dataset: CatalogDataset): boolean => {
  if (!measure.where) return false;
  const type = byKey(dataset, measure.where.column)?.type;
  return !type || filterProblem(measure.where, type) !== null;
};

/** The definition the API gets: parts that aren't filled in yet are left out. */
export function usableDefinition(definition: ReportDefinition, dataset: CatalogDataset, mode: ReportMode = modeOf(definition)): ReportDefinition {
  const summary = mode === 'summary';
  const kept: ReportDefinition = {
    ...definition,
    columns: summary ? [] : definition.columns,
    group_by: summary ? definition.group_by : [],
    measures: summary
      ? definition.measures
          .filter((measure) => !whereProblem(measure, dataset))
          .map((measure) => ({ ...measure, label: measure.label?.trim() || null, where: measure.where && usableFilter(measure.where, dataset) }))
      : [],
    filters: definition.filters.flatMap((filter) => usableFilter(filter, dataset) ?? []),
    calculations: [],
  };
  for (const calculation of definition.calculations) {
    const sides = calculationSides(kept, dataset, mode, kept.calculations.length);
    if (!calculationProblem(calculation, sides)) kept.calculations.push({ ...calculation, label: calculation.label.trim() });
  }
  const figures = new Set([...kept.measures, ...kept.calculations].map((item) => item.key));
  const values = definition.chart?.values.filter((key) => figures.has(key)) ?? [];
  const sortable = new Set([
    ...(summary ? [...kept.group_by, ...kept.measures].map((item) => item.key) : dataset.columns.map((column) => column.key)),
    ...kept.calculations.map((item) => item.key),
  ]);
  return {
    ...kept,
    chart: summary && kept.group_by.length && values.length && definition.chart ? { ...definition.chart, values } : null,
    sort: definition.sort && sortable.has(definition.sort.column) ? definition.sort : null,
  };
}

/** What is still missing, in words, or null when the whole report can be saved. */
export function unfinished(definition: ReportDefinition, dataset: CatalogDataset, mode: ReportMode): string | null {
  if (definition.filters.some((filter) => !usableFilter(filter, dataset))) return 'Finish or remove the filters that are not filled in yet.';
  if (mode === 'summary' && definition.measures.some((measure) => whereProblem(measure, dataset))) {
    return 'Finish or remove the "Only count" conditions that are not filled in yet.';
  }
  if (definition.calculations.length !== usableDefinition(definition, dataset, mode).calculations.length) {
    return 'Finish or remove the calculations that are not filled in yet.';
  }
  return null;
}

export const hasSomethingToShow = (definition: ReportDefinition): boolean => Boolean(definition.columns.length || definition.measures.length);

/** Takes out everything this person can't use, for editing or copying somebody else's report. */
export function withoutUnknownColumns(definition: ReportDefinition, dataset: CatalogDataset): { definition: ReportDefinition; removed: boolean } {
  const known = (key: string | null | undefined) => !key || dataset.columns.some((column) => column.key === key);
  const kept: ReportDefinition = {
    ...definition,
    columns: definition.columns.filter(known),
    filters: definition.filters.filter((filter) => known(filter.column)),
    group_by: definition.group_by.filter((group) => known(group.column)),
    measures: definition.measures.filter((measure) => known(measure.column) && known(measure.where?.column)),
  };
  const usable = usableDefinition(kept, dataset, modeOf(definition));
  const count = (item: ReportDefinition) => item.columns.length + item.filters.length + item.group_by.length + item.measures.length + item.calculations.length;
  const removed = count(kept) !== count(definition) || usable.calculations.length !== definition.calculations.length || (!usable.sort && !!definition.sort);
  return removed ? { definition: { ...kept, calculations: usable.calculations, chart: usable.chart, sort: usable.sort }, removed } : { definition, removed };
}
