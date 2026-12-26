import type { ChartData } from '@/lib/time-in-stage';
import { formatValue } from './definition';
import type { ReportDefinition, ResultColumn, ResultRow } from './types';

/** More groups than this don't fit side by side. */
export const MAX_CATEGORIES = 40;
const MAX_SERIES = 8;

export interface ReportChartData extends ChartData {
  /** Groups left out of the picture. */
  left_out: number;
  suffix: string;
  /** What the reader has to know about the picture. */
  note: string;
}

/**
 * The rows of a summary as a chart. One figure split by two groups gets a series for each
 * value of the second group; otherwise each row is a category and each figure a series.
 */
export function chartData(definition: ReportDefinition, columns: ResultColumn[], rows: ResultRow[]): ReportChartData | null {
  const find = (key: string) => columns.find((column) => column.key === key);
  const groups = definition.group_by.flatMap((group) => find(group.key) ?? []);
  const values = definition.chart?.values.flatMap((key) => find(key) ?? []) ?? [];
  if (!groups.length || !values.length) return null;

  const name = (group: ResultColumn, row: ResultRow) => {
    const text = formatValue(group, row[group.key]);
    return text === '-' ? 'Blank' : text;
  };
  const amount = (row: ResultRow, column: ResultColumn) => Number(row[column.key] ?? 0);

  let categories: string[];
  let series: ChartData['series'];
  const splits = groups.length === 2 && values.length === 1 ? [...new Set(rows.map((row) => name(groups[1], row)))] : [];
  if (splits.length > 1 && splits.length <= MAX_SERIES) {
    categories = [...new Set(rows.map((row) => name(groups[0], row)))];
    const cells = new Map(rows.map((row) => [`${name(groups[0], row)}\n${name(groups[1], row)}`, amount(row, values[0])]));
    series = splits.map((split) => ({ name: split, data: categories.map((category) => cells.get(`${category}\n${split}`) ?? 0) }));
  } else {
    categories = rows.map((row) => groups.map((group) => name(group, row)).join(' · '));
    series = values.map((value) => ({ name: value.label, data: rows.map((row) => amount(row, value)) }));
  }

  const left_out = Math.max(0, categories.length - MAX_CATEGORIES);
  const shown = series.map((item) => ({ ...item, data: item.data.slice(0, MAX_CATEGORIES) }));
  const all = (type: ResultColumn['type']) => values.every((value) => value.type === type);
  const notes = [
    values.length === 1 ? values[0].label : null,
    all('money') ? 'In dollars' : null,
    left_out ? `The first ${MAX_CATEGORIES} of ${categories.length}, in the order of the table` : null,
    shown.some((item) => item.data.some((value) => value < 0)) ? 'Amounts below zero are not drawn; see the table' : null,
  ];
  return { categories: categories.slice(0, MAX_CATEGORIES), series: shown, left_out, suffix: all('percent') ? '%' : '', note: notes.filter(Boolean).join('. ') };
}
