import { describe, expect, it } from 'vitest';
import { csvExportUrl } from './download-csv';
import {
  avgDaysByStageChart,
  breachesByStageChart,
  cleanParams,
  countLabel,
  formatDays,
  formatMinutes,
  formatWeekdayDuration,
  joinParts,
  onTimeByWeekChart,
  rowBarSegments,
  slaDrillDown,
  stageBarSegments,
  stageCodeLabel,
  stageColorSlot,
  weekLabel,
  type AvgDaysByStagePoint,
  type StageInfo,
} from './time-in-stage';

const stage = (key: string, label: string, side: 'job' | 'shop' | 'install', in_total = true): StageInfo => ({
  key, label, side, side_label: side, in_total, source: '', note: null,
});

const STAGES: StageInfo[] = [
  stage('drafting', 'Drafting', 'job'),
  stage('sales_ct', 'SCT', 'job'),
  stage('slab_smith', 'SlabSmith', 'job', false),
  stage('cut', 'Cut', 'shop'),
  stage('install', 'Install', 'install', false),
];

describe('formatting', () => {
  it('writes days in plain words', () => {
    expect(formatDays(1)).toBe('1 day');
    expect(formatDays(0)).toBe('0 days');
    expect(formatDays(13)).toBe('13 days');
    expect(formatDays(2.25)).toBe('2.3 days');
    expect(formatDays(null)).toBe('-');
    expect(formatDays(undefined)).toBe('-');
  });

  it('writes timer minutes as hours and minutes', () => {
    expect(formatMinutes(0)).toBe('0m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
    expect(formatMinutes(750)).toBe('12h 30m');
    expect(formatMinutes(null)).toBe('-');
  });

  it('writes weekday time as days and hours', () => {
    expect(formatWeekdayDuration(0)).toBe('0h');
    expect(formatWeekdayDuration(5 * 60)).toBe('5h');
    expect(formatWeekdayDuration(48 * 60)).toBe('2d');
    expect(formatWeekdayDuration(76 * 60)).toBe('3d 4h');
    expect(formatWeekdayDuration(undefined)).toBe('-');
  });

  it('joins only the parts that exist', () => {
    expect(joinParts('21076', null, 'Smith Homes', '', undefined, 12)).toBe('21076 - Smith Homes - 12');
  });

  it('labels a week by its Monday without shifting the date', () => {
    expect(weekLabel('2026-11-09')).toBe('Nov 9');
    expect(weekLabel('2026-01-05')).toBe('Jan 5');
    expect(weekLabel('')).toBe('');
  });
});

describe('cleanParams', () => {
  it('drops empty and "all" filters and keeps real values, including false and 0', () => {
    expect(cleanParams({ a: '', b: undefined, c: null, d: 'all', e: 'STANDARD', f: 0, g: false, h: 12 })).toEqual({
      e: 'STANDARD', f: 0, g: false, h: 12,
    });
  });
});

describe('csvExportUrl', () => {
  it('keeps the filters, asks for csv and leaves the row limit out', () => {
    expect(csvExportUrl('/api/v1/reports/sla-delays', { level: 'job', account_id: 3, limit: 5000, exclude_hold_days: true }))
      .toBe('/api/v1/reports/sla-delays?level=job&account_id=3&exclude_hold_days=true&format=csv');
  });
});

describe('stage bar', () => {
  it('only holds the stages counted in the totals, and adds up to 100%', () => {
    const segments = rowBarSegments(
      { stage_days: { drafting: 3, sales_ct: 4, slab_smith: 1, cut: 1, install: 5 }, open_stage: 'cut' },
      STAGES,
    );
    expect(segments.map((s) => [s.stage, s.days])).toEqual([['drafting', 3], ['sales_ct', 4], ['cut', 1]]);
    expect(segments.reduce((sum, s) => sum + s.percent, 0)).toBeCloseTo(100);
    expect(segments[1].percent).toBeCloseTo(50);
    expect(segments.map((s) => s.isOpen)).toEqual([false, false, true]);
  });

  it('skips stages with no days or zero days', () => {
    const segments = rowBarSegments({ stage_days: { drafting: 0, sales_ct: null, cut: 2 }, open_stage: null }, STAGES);
    expect(segments.map((s) => s.stage)).toEqual(['cut']);
    expect(segments[0].percent).toBe(100);
  });

  it('is empty when nothing has been counted yet', () => {
    expect(rowBarSegments({ stage_days: {}, open_stage: null }, STAGES)).toEqual([]);
    expect(stageBarSegments([])).toEqual([]);
  });
});

describe('chart data', () => {
  const point = (key: string, label: string, side: 'job' | 'shop' | 'install', avg: number | null, in_total = true): AvgDaysByStagePoint => ({
    stage: key, label, side, in_total, fab_count: 1, total_days: avg ?? 0, avg_days: avg,
  });

  it('stacks the counted stages into one bar per side', () => {
    const chart = avgDaysByStageChart([
      point('drafting', 'Drafting', 'job', 2.5),
      point('sales_ct', 'SCT', 'job', 4),
      point('slab_smith', 'SlabSmith', 'job', 1, false),
      point('cut', 'Cut', 'shop', 2),
      point('install', 'Install', 'install', 3, false),
    ]);
    expect(chart.categories).toEqual(['Job side', 'Shop side']);
    expect(chart.series).toEqual([
      { name: 'Drafting', data: [2.5, 0], colorSlot: 0 },
      { name: 'SCT', data: [4, 0], colorSlot: 1 },
      { name: 'Cut', data: [0, 2], colorSlot: 2 },
    ]);
  });

  it('shows a single side when only one has data', () => {
    const chart = avgDaysByStageChart([point('drafting', 'Drafting', 'job', 2), point('cut', 'Cut', 'shop', null)]);
    expect(chart.categories).toEqual(['Job side']);
    expect(chart.series).toEqual([{ name: 'Drafting', data: [2], colorSlot: 0 }]);
  });

  it('keeps a stage on its own color when another stage has no data', () => {
    const chart = avgDaysByStageChart([point('drafting', 'Drafting', 'job', null), point('sales_ct', 'SCT', 'job', 3), point('cut', 'Cut', 'shop', 2)]);
    expect(chart.series.map((s) => [s.name, s.colorSlot])).toEqual([['SCT', 1], ['Cut', 2]]);
    expect(stageColorSlot(STAGES, 'cut')).toBe(2);
    expect(stageColorSlot(STAGES, 'slab_smith')).toBe(3); // not counted in the totals: after the counted ones
  });

  it('is empty with no data or only zeros', () => {
    expect(avgDaysByStageChart(undefined)).toEqual({ categories: [], series: [] });
    expect(avgDaysByStageChart([])).toEqual({ categories: [], series: [] });
    expect(avgDaysByStageChart([point('drafting', 'Drafting', 'job', 0)])).toEqual({ categories: [], series: [] });
  });

  it('maps breaches per stage, keeping stages with none', () => {
    const chart = breachesByStageChart([
      { stage: 'drafting', label: 'Drafting', side: 'job', stages_checked: 4, breaches: 1, total_delay_days: 4 },
      { stage: 'sales_ct', label: 'SCT', side: 'job', stages_checked: 5, breaches: 0, total_delay_days: 0 },
    ]);
    expect(chart).toEqual({ categories: ['Drafting', 'SCT'], series: [{ name: 'Stages over SLA', data: [1, 0] }] });
    expect(breachesByStageChart([])).toEqual({ categories: [], series: [] });
    expect(breachesByStageChart(null)).toEqual({ categories: [], series: [] });
  });

  it('maps % on time per week, for one week or many', () => {
    const one = onTimeByWeekChart([{ week_start: '2026-11-09', stages_checked: 4, stages_on_time: 2, on_time_percent: 50 }]);
    expect(one).toEqual({ categories: ['Nov 9'], series: [{ name: '% on time', data: [50] }] });
    const many = onTimeByWeekChart([
      { week_start: '2026-11-02', stages_checked: 5, stages_on_time: 5, on_time_percent: 100 },
      { week_start: '2026-11-09', stages_checked: 4, stages_on_time: 2, on_time_percent: 50 },
    ]);
    expect(many.categories).toEqual(['Nov 2', 'Nov 9']);
    expect(many.series[0].data).toEqual([100, 50]);
    expect(onTimeByWeekChart(undefined)).toEqual({ categories: [], series: [] });
  });
});

describe('slaDrillDown', () => {
  it('goes from an account to its jobs, and from a job to its FABs', () => {
    expect(slaDrillDown('account', { account_id: 7 })).toEqual({ level: 'job', filter: { account_id: 7 } });
    expect(slaDrillDown('job', { account_id: 7, job_id: 31 })).toEqual({ level: 'fab', filter: { job_id: 31 } });
  });

  it('has nowhere to go from a FAB, or from a row with no id', () => {
    expect(slaDrillDown('fab', { job_id: 31 })).toBeNull();
    expect(slaDrillDown('account', { account_id: null })).toBeNull();
    expect(slaDrillDown('job', {})).toBeNull();
  });
});

describe('labels', () => {
  it('uses the singular word for exactly one', () => {
    expect(countLabel(1, 'FAB')).toBe('1 FAB');
    expect(countLabel(6, 'FAB')).toBe('6 FABs');
    expect(countLabel(0, 'FAB')).toBe('0 FABs');
    expect(countLabel(undefined, 'job')).toBe('0 jobs');
    expect(countLabel(2, 'stage over SLA', 'stages over SLA')).toBe('2 stages over SLA');
  });

  it('turns a stage code into words', () => {
    expect(stageCodeLabel('cut_list')).toBe('Cut list');
    expect(stageCodeLabel('install_completion')).toBe('Install completion');
    expect(stageCodeLabel('drafting')).toBe('Drafting');
    expect(stageCodeLabel('')).toBe('-');
    expect(stageCodeLabel(null)).toBe('-');
  });
});
