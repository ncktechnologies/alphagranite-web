import { describe, expect, it } from 'vitest';
import {
  barListHeight, drillListUrl, drillNotes, fabsByShopStageChart, fabsBySlaStatusChart, redosByDepartmentChart, sqftByInstallerChart,
  sqftByWeekChart, type DrillDetails, type FigureDrill,
} from './report-drill';

const drill = (figure: string, count = 1): FigureDrill => ({ list_key: 'fabs', filters: { drill: `report?figure=${figure}` }, count, fab_count: count });

const details = (values: Partial<DrillDetails> = {}): DrillDetails => ({
  report: 'Install Performance', label: 'Installs', period: 'Dec 1, 2026 to Dec 26, 2026', unit: { one: 'FAB', many: 'FABs' }, count: 12, fab_count: 12,
  job_count: 8, removed_count: 0, without_fab_count: 0, missing_fab_count: 0, why: null, rows: [], ...values,
});

describe('chart data', () => {
  const charts = [redosByDepartmentChart, fabsByShopStageChart, sqftByInstallerChart, sqftByWeekChart, fabsBySlaStatusChart];

  it('is empty when there are no points, or every value is zero', () => {
    for (const chart of charts) {
      for (const points of [undefined, null, []]) expect(chart(points)).toEqual({ categories: [], series: [], drills: [] });
    }
    expect(fabsBySlaStatusChart([{ stage: 'SCT', green: 0, yellow: 0, red: 0 }]).categories).toEqual([]);
  });

  it('draws one point', () => {
    const behind = drill('department:4', 3);
    expect(redosByDepartmentChart([{ label: 'Install', redo_count: 3, drills: { redo_count: behind } }])).toEqual({
      categories: ['Install'],
      series: [{ name: 'AG Redo FABs', data: [3] }],
      drills: [[behind]],
    });
    expect(sqftByInstallerChart([{ label: 'Pat Quinn', sqft_installed: 120.5 }])).toEqual({
      categories: ['Pat Quinn'], series: [{ name: 'Sq ft installed', data: [120.5] }], drills: [[null]],
    });
  });

  it('keeps each series, its color and the drill behind every bar in line', () => {
    const chart = fabsBySlaStatusChart([
      { stage: 'Drafting', green: 4, yellow: 0, red: 2, drills: { green: drill('d:g', 4), yellow: null, red: drill('d:r', 2) } },
      { stage: 'SCT', green: 0, yellow: 1, red: 0, drills: { green: null, yellow: drill('s:y'), red: null } },
    ]);
    expect(chart.categories).toEqual(['Drafting', 'SCT']);
    expect(chart.series).toEqual([
      { name: 'On track', data: [4, 0], colorSlot: 5 },
      { name: 'At risk', data: [0, 1], colorSlot: 3 },
      { name: 'Over SLA', data: [2, 0], colorSlot: 7 },
    ]);
    expect(chart.drills.map((row) => row.map((item) => item?.filters.drill ?? null))).toEqual([
      ['report?figure=d:g', null], [null, 'report?figure=s:y'], ['report?figure=d:r', null],
    ]);
  });

  it('shows moving and stalled FABs per stage, and templated next to installed per week', () => {
    expect(fabsByShopStageChart([{ label: 'Cut', moving: 5, stalled: 2 }]).series.map((series) => series.data)).toEqual([[5], [2]]);
    const weeks = sqftByWeekChart([
      { week_start: '2026-12-14', sqft_templated: 300, sqft_installed: 120 },
      { week_start: '2026-12-21', sqft_templated: 0, sqft_installed: 80 },
    ]);
    expect(weeks.categories).toEqual(['Dec 14', 'Dec 21']); // the Monday itself, in every time zone
    expect(weeks.series.map((series) => series.data)).toEqual([[300, 0], [120, 80]]);
  });

  it('grows a bar list with its bars', () => {
    const of = (length: number) => barListHeight({ categories: Array(length).fill('x'), series: [] });
    expect([of(1), of(25)]).toEqual([180, 910]);
  });
});

describe('opening a list', () => {
  it('carries the whole key and the figure clicked in the address', () => {
    const key = "install-performance?installer_name=O%27Neil+%26+Sons&figure=installs:4";
    const url = new URL(drillListUrl('fabs', key, 24), 'http://x');
    expect([url.pathname, url.searchParams.get('drill'), url.searchParams.get('count')]).toEqual(['/sales', key, '24']);
    expect(drillListUrl('jobs', 'a?figure=b', 1)).toMatch(/^\/create-jobs\?drill=/);
  });

  it('says nothing when the list and the figure match', () => {
    expect(drillNotes(details(), 'fabs', 12)).toEqual([]);
    expect(drillNotes(details(), 'fabs')).toEqual([]);
  });

  it('says why the list is shorter or longer than expected', () => {
    const installs = details({ unit: { one: 'install', many: 'installs' }, count: 14, why: 'Counted once for each.', removed_count: 1, missing_fab_count: 1 });
    expect(drillNotes(installs, 'fabs', 14)).toEqual([
      'The figure counts 14 installs, on 12 FABs. Counted once for each.',
      "1 record of 14 can't be listed, because the FAB no longer exists.",
      'Includes 1 archived or deleted FAB, which View All Fabs normally hides.',
    ]);
    expect(drillNotes(details(), 'fabs', 11)).toEqual(['The report showed 11 FABs. It has changed since, and is now 12.']);
  });

  it('names only the missing FAB when that is the whole difference', () => {
    const gone = details({ unit: { one: 'install', many: 'installs' }, count: 1, fab_count: 0, missing_fab_count: 1, why: 'Counted once for each.' });
    expect(drillNotes(gone, 'fabs', 1)).toEqual(["1 record of 1 can't be listed, because the FAB no longer exists."]);
  });

  it('says how many jobs the FABs belong to', () => {
    expect(drillNotes(details(), 'jobs', 12)).toEqual(['The 12 FABs belong to 8 jobs.']);
    expect(drillNotes(details({ count: 1, fab_count: 1, job_count: 1 }), 'jobs', 1)).toEqual(['The FAB belongs to 1 job.']);
  });
});
