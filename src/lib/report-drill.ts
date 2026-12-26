/**
 * From a figure in a report to the FABs (or jobs) behind it.
 *
 * The API gives each figure a drill key (the report, its filters and the figure's name).
 * The same key opens the list inside the report (GET /reports/drill), View All Fabs and
 * Manage Jobs, so all three always hold exactly the records the figure counts.
 */
import { countLabel, weekLabel, type ChartData } from '@/lib/time-in-stage';

export interface FigureDrill {
  list_key: 'fabs' | 'jobs';
  filters: { drill: string };
  /** Records the figure counts (installs, timer sessions, FABs...). */
  count: number;
  /** Different FABs among them. */
  fab_count: number;
}

/** Column or series key -> its drill; null when the figure counts nothing. */
export type FigureDrills = Record<string, FigureDrill | null | undefined>;

export interface DrillFab {
  fab_id: number;
  fab_type: string | null;
  current_stage: string | null;
  input_area: string | null;
  total_sqft: number | null;
  job_id: number | null;
  job_number: string | null;
  job_name: string | null;
  account_name: string | null;
  removed: 'archived' | 'deleted' | null;
  /** How many of the figure's records are this FAB's. */
  records: number;
}

export interface DrillDetails {
  report: string;
  label: string;
  period: string;
  unit: { one: string; many: string };
  count: number;
  fab_count: number;
  job_count: number;
  removed_count: number;
  without_fab_count: number;
  missing_fab_count: number;
  why: string | null;
  rows: DrillFab[];
}

export type DrillList = 'fabs' | 'jobs';

const LIST_PATH: Record<DrillList, string> = { fabs: '/sales', jobs: '/create-jobs' };

/** The list limited to a figure's records. `count` is the figure clicked, so the list can say if it has changed since. */
export function drillListUrl(list: DrillList, key: string, count: number): string {
  return `${LIST_PATH[list]}?${new URLSearchParams({ drill: key, count: String(count) })}`;
}

/** "24 installs", "1 FAB". */
export const recordsText = (details: Pick<DrillDetails, 'unit'>, count: number): string =>
  countLabel(count, details.unit.one, details.unit.many);

/** Everything that makes a list look different from the figure clicked, in plain words. Empty when they simply match. */
export function drillNotes(details: DrillDetails, list: DrillList, clicked?: number | null): string[] {
  const notes: string[] = [];
  const fabs = countLabel(details.fab_count, 'FAB');
  if (clicked != null && clicked !== details.count) {
    notes.push(`The report showed ${recordsText(details, clicked)}. It has changed since, and is now ${details.count}.`);
  }
  const notListed = details.missing_fab_count + details.without_fab_count;
  if (details.count > details.fab_count + notListed) {
    notes.push([`The figure counts ${recordsText(details, details.count)}, on ${fabs}.`, details.why].filter(Boolean).join(' '));
  }
  if (notListed > 0) {
    notes.push(`${countLabel(notListed, 'record')} of ${details.count} can't be listed, because the FAB no longer exists.`);
  }
  if (list === 'jobs') {
    notes.push(`${details.fab_count === 1 ? 'The FAB belongs' : `The ${fabs} belong`} to ${countLabel(details.job_count, 'job')}.`);
  } else if (details.removed_count > 0) {
    notes.push(`Includes ${countLabel(details.removed_count, 'archived or deleted FAB')}, which View All Fabs normally hides.`);
  }
  return notes;
}

// ---------------------------------------------------------------------------------------
// Charts: the `series` block of each report as chart data, with the drill behind every bar
// ---------------------------------------------------------------------------------------

export interface DrillChartData extends ChartData {
  /** drills[series][category] */
  drills: (FigureDrill | null)[][];
}

type Point = { drills?: FigureDrills };

function drillChart<T extends Point>(
  points: T[] | undefined | null,
  label: (point: T) => string,
  series: { key: keyof T & string; name: string; colorSlot?: number }[],
): DrillChartData {
  const list = points ?? [];
  if (!list.some((point) => series.some(({ key }) => Number(point[key]) > 0))) return { categories: [], series: [], drills: [] };
  return {
    categories: list.map(label),
    series: series.map(({ key, ...rest }) => ({ ...rest, data: list.map((point) => Number(point[key]) || 0) })),
    drills: series.map(({ key }) => list.map((point) => point.drills?.[key] ?? null)),
  };
}

export interface RedosByDepartmentPoint extends Point { label: string; redo_count: number }
export const redosByDepartmentChart = (points?: RedosByDepartmentPoint[] | null) =>
  drillChart(points, (point) => point.label, [{ key: 'redo_count', name: 'AG Redo FABs' }]);

export interface ShopStagePoint extends Point { label: string; moving: number; stalled: number }
export const fabsByShopStageChart = (points?: ShopStagePoint[] | null) =>
  drillChart(points, (point) => point.label, [
    { key: 'moving', name: 'Changed in the last 14 days', colorSlot: 0 },
    { key: 'stalled', name: 'No change for more than 14 days', colorSlot: 1 },
  ]);

export interface SqftByInstallerPoint extends Point { label: string; sqft_installed: number }
export const sqftByInstallerChart = (points?: SqftByInstallerPoint[] | null) =>
  drillChart(points, (point) => point.label, [{ key: 'sqft_installed', name: 'Sq ft installed' }]);

export interface SqftByWeekPoint extends Point { week_start: string; sqft_templated: number; sqft_installed: number }
export const sqftByWeekChart = (points?: SqftByWeekPoint[] | null) =>
  drillChart(points, (point) => weekLabel(point.week_start), [
    { key: 'sqft_templated', name: 'Sq ft templated', colorSlot: 0 },
    { key: 'sqft_installed', name: 'Sq ft installed', colorSlot: 1 },
  ]);

export interface ServiceStagePoint extends Point { stage: string; green: number; yellow: number; red: number }
export const fabsBySlaStatusChart = (points?: ServiceStagePoint[] | null) =>
  drillChart(points, (point) => point.stage, [
    { key: 'green', name: 'On track', colorSlot: 5 },
    { key: 'yellow', name: 'At risk', colorSlot: 3 },
    { key: 'red', name: 'Over SLA', colorSlot: 7 },
  ]);

/** Height for a left-to-right bar chart, so each bar keeps room for its label. */
export const barListHeight = (data: ChartData): number => Math.max(180, data.categories.length * 34 + 60);
