/** What the report builder does to a report definition, kept apart from the screen. */
import type {
  CatalogColumn,
  CatalogDataset,
  ColumnType,
  Period,
  ReportDefinition,
  ReportFilter,
  ResultColumn,
  ResultValue,
} from './types';

export const MAX_COLUMNS = 40;
export const MAX_FILTERS = 20;

export const OPERATOR_LABELS: Record<string, string> = {
  contains: 'contains',
  not_contains: "doesn't contain",
  equals: 'is',
  starts_with: 'starts with',
  in: 'is one of',
  not_in: 'is not one of',
  gte: 'is at least',
  lte: 'is at most',
  between: 'is between',
  on: 'is on',
  on_or_after: 'is on or after',
  on_or_before: 'is on or before',
  today: 'is today',
  this_week: 'is this week',
  last_week: 'is last week',
  this_month: 'is this month',
  last_month: 'is last month',
  this_year: 'is this year',
  last_year: 'is last year',
  last_days: 'is in the last',
  next_days: 'is in the next',
  is_yes: 'is yes',
  is_no: 'is no',
  is_empty: 'is blank',
  is_not_empty: 'is not blank',
};

export const operatorLabel = (operator: string): string => OPERATOR_LABELS[operator] ?? operator.replace(/_/g, ' ');

export type InputKind = 'none' | 'text' | 'choices' | 'number' | 'number_range' | 'days' | 'date' | 'date_range';

const NO_INPUT = new Set([
  'is_empty', 'is_not_empty', 'is_yes', 'is_no', 'today', 'this_week', 'last_week', 'this_month', 'last_month',
  'this_year', 'last_year',
]);

/** What a filter asks for after its operator. */
export function inputKind(type: ColumnType, operator: string): InputKind {
  if (NO_INPUT.has(operator)) return 'none';
  if (operator === 'last_days' || operator === 'next_days') return 'days';
  if (type === 'choice') return 'choices';
  if (type === 'number' || type === 'money' || type === 'percent') return operator === 'between' ? 'number_range' : 'number';
  if (type === 'date') return operator === 'between' ? 'date_range' : 'date';
  return 'text';
}

export function newDefinition(dataset: CatalogDataset): ReportDefinition {
  const known = new Set(dataset.columns.map((column) => column.key));
  return {
    dataset: dataset.key,
    columns: dataset.default_columns.filter((key) => known.has(key)),
    filters: dataset.default_filters.filter((filter) => known.has(filter.column)),
    sort: null,
    group_by: [],
    measures: [],
    calculations: [],
    totals: false,
    chart: null,
  };
}

export function newFilter(column: CatalogColumn, operators: Record<ColumnType, string[]>): ReportFilter {
  return { column: column.key, operator: operators[column.type][0], value: null, value_to: null };
}

/** The filter with another operator; what was typed stays when the new operator asks for the same thing. */
export function withOperator(filter: ReportFilter, type: ColumnType, operator: string): ReportFilter {
  const before = inputKind(type, filter.operator);
  const after = inputKind(type, operator);
  if (before === after) return { ...filter, operator };
  const alike = before.replace('_range', '') === after.replace('_range', '');
  return { column: filter.column, operator, value: alike ? filter.value : null, value_to: null };
}

const isBlank = (value: unknown) => value === null || value === undefined || String(value).trim() === '';
const isNumber = (value: unknown) => !isBlank(value) && Number.isFinite(Number(value));

/** Why a filter can't be used yet, or null when it is complete. */
export function filterProblem(filter: ReportFilter, type: ColumnType): string | null {
  const { value, value_to: end } = filter;
  switch (inputKind(type, filter.operator)) {
    case 'none':
      return null;
    case 'choices':
      return Array.isArray(value) && value.length ? null : 'Choose at least one value';
    case 'number':
      return isNumber(value) ? null : 'Enter a number';
    case 'number_range':
      if (!isNumber(value) || !isNumber(end)) return 'Enter both numbers';
      return Number(end) < Number(value) ? 'The second number is smaller than the first' : null;
    case 'days': {
      const days = Number(value);
      return isNumber(value) && Number.isInteger(days) && days >= 1 && days <= 3650
        ? null
        : 'Enter a whole number of days, 1 to 3650';
    }
    case 'date':
      return isBlank(value) ? 'Choose a date' : null;
    case 'date_range':
      if (isBlank(value) || isBlank(end)) return 'Choose both dates';
      return String(end) < String(value) ? 'The end date is before the start date' : null;
    default:
      return isBlank(value) ? 'Enter some text' : null;
  }
}

const cleanFilter = (filter: ReportFilter, type: ColumnType): ReportFilter => {
  const kind = inputKind(type, filter.operator);
  const number = kind === 'number' || kind === 'number_range' || kind === 'days';
  const read = (value: ReportFilter['value']) => (number ? Number(value) : typeof value === 'string' ? value.trim() : value);
  return {
    column: filter.column,
    operator: filter.operator,
    value: kind === 'none' ? null : (read(filter.value) ?? null),
    value_to: kind.endsWith('_range') ? (read(filter.value_to) as string | number) : null,
  };
};

const typeOf = (dataset: CatalogDataset, key: string) => dataset.columns.find((column) => column.key === key)?.type;

/** A filter ready for the API, or null while it isn't filled in. */
export function usableFilter(filter: ReportFilter, dataset: CatalogDataset): ReportFilter | null {
  const type = typeOf(dataset, filter.column);
  return type && !filterProblem(filter, type) ? cleanFilter(filter, type) : null;
}

export function toggleColumn(definition: ReportDefinition, key: string): ReportDefinition {
  if (!definition.columns.includes(key)) {
    return definition.columns.length < MAX_COLUMNS ? { ...definition, columns: [...definition.columns, key] } : definition;
  }
  return {
    ...definition,
    columns: definition.columns.filter((column) => column !== key),
    // A table can't show it is sorted by a column that isn't there.
    sort: definition.sort?.column === key ? null : definition.sort,
  };
}

/** A list column's number can be a name: an id or a year gets no thousands separator. */
const isName = (key: string) => !/^(value|calc)_/.test(key) && /(^|_)(id|year)$/.test(key);

/** Columns in the order of their groups, the way the lists show them. */
export function columnGroups(columns: CatalogColumn[]): { group: string; columns: CatalogColumn[] }[] {
  const groups = new Map<string, CatalogColumn[]>();
  for (const column of columns) groups.set(column.group, [...(groups.get(column.group) ?? []), column]);
  return [...groups].map(([group, items]) => ({ group, columns: items }));
}

// ---------------------------------------------------------------- display

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-01-05" -> "Jan 05, 2026", without going through a time zone. */
export function formatDay(value: unknown): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
  return match ? `${MONTHS[Number(match[2]) - 1] ?? match[2]} ${match[3]}, ${match[1]}` : String(value ?? '');
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** A grouped date is the first day of its period: say which period it is. */
function formatPeriod(day: string, by: Period): string {
  const [year, month] = [day.slice(0, 4), Number(day.slice(5, 7))];
  if (by === 'year') return year;
  if (by === 'quarter') return `Q${Math.ceil(month / 3)} ${year}`;
  if (by === 'month') return `${MONTHS[month - 1]} ${year}`;
  return formatDay(day);
}

export function formatValue(column: Pick<ResultColumn, 'key' | 'type' | 'by'>, value: ResultValue | undefined): string {
  if (column.type === 'yes_no') return value ? 'Yes' : 'No';
  if (value === null || value === undefined || value === '') return '-';
  if (column.type === 'date') return column.by ? formatPeriod(String(value), column.by) : formatDay(value);
  if (column.type === 'money') return money.format(Number(value));
  if (column.type === 'percent') return `${number.format(Number(value))}%`;
  if (column.type === 'number') return isName(column.key) ? String(value) : number.format(Number(value));
  return String(value);
}

/** A filter in words: "Shop date is between Jan 05, 2026 and Jan 09, 2026". */
export function describeFilter(
  filter: ReportFilter,
  column: Pick<CatalogColumn, 'key' | 'label' | 'type'>,
  valueLabels: Record<string, string> = {},
): string {
  const start = `${column.label} ${operatorLabel(filter.operator)}`;
  const show = (value: ReportFilter['value']) =>
    column.type === 'choice' ? (valueLabels[String(value)] ?? String(value)) : formatValue(column, value as ResultValue);
  switch (inputKind(column.type, filter.operator)) {
    case 'none':
      return start;
    case 'days':
      return `${start} ${filter.value} ${Number(filter.value) === 1 ? 'day' : 'days'}`;
    case 'choices': {
      const values = Array.isArray(filter.value) ? filter.value : [];
      const shown = values.slice(0, 3).map(show).join(', ');
      return `${start} ${shown}${values.length > 3 ? ` and ${values.length - 3} more` : ''}`;
    }
    case 'number_range':
    case 'date_range':
      return `${start} ${show(filter.value ?? null)} and ${show(filter.value_to ?? null)}`;
    default:
      return `${start} ${show(filter.value ?? null)}`;
  }
}

/** The API's own words for what went wrong. */
export function errorText(error: unknown, fallback: string): string {
  const body = (error as { data?: { detail?: unknown; message?: unknown } } | undefined)?.data;
  const detail = Array.isArray(body?.detail) ? body.detail[0] : body?.detail;
  const parts = detail as { message?: unknown; msg?: unknown } | string | undefined;
  const text = typeof parts === 'string' ? parts : (parts?.message ?? parts?.msg ?? body?.message);
  return typeof text === 'string' && text ? text.replace(/^Value error, /, '') : fallback;
}

/** A file name from a report name: "FABs / this week" -> "FABs-this-week.csv". */
export const csvFileName = (name: string): string =>
  `${name.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'custom-report'}.csv`;
