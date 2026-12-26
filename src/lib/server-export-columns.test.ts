import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FAB_LIST_TABLES } from './fab-list-tables';
import { UI_ONLY_COLUMN_IDS } from './table-export';

/**
 * Guard: a table that exports "All pages" must only show columns the server can export.
 *
 * server-export-columns.json is a copy of the backend's tests/snapshots/export_columns.json
 * (every column id each server export knows; the backend has a test that keeps that file
 * true). If a column is added to one of these tables without adding it to the server's
 * column set, the server would leave it out of the file - this test fails first.
 * To fix a failure: add the column to the server's set, update the backend snapshot
 * (UPDATE_EXPORT_SNAPSHOT=1 pytest tests/test_export_column_snapshot.py) and copy it here.
 */
const fromRoot = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(fromRoot(path), 'utf8');

const serverColumns: Record<string, string[]> = JSON.parse(read('src/lib/server-export-columns.json'));

const ID = /\bid:\s*['"]([A-Za-z0-9_]+)['"]/;
const ACCESSOR_KEY = /\baccessorKey:\s*['"]([A-Za-z0-9_]+)['"]/;

/**
 * Every column id a table source file defines: each id: '...', and each accessorKey: '...'
 * of a column that has no id of its own (written on the same line or the line before).
 */
function columnIdsIn(path: string): Set<string> {
  const ids = new Set<string>();
  const lines = read(path).split('\n');
  lines.forEach((line, index) => {
    const id = line.match(ID);
    if (id) ids.add(id[1]);
    const accessorKey = line.match(ACCESSOR_KEY);
    if (accessorKey && !id && !ID.test(lines[index - 1] ?? '')) ids.add(accessorKey[1]);
  });
  return ids;
}

interface ConvertedTable {
  name: string;
  /** Key in the server snapshot. */
  serverSet: string;
  /** The file that defines the table's columns. */
  source: string;
  /** The columns the page asks the table to show; omitted when it shows every column in the file. */
  shown?: string[];
  /** Columns the table shows whatever the page asks for. */
  always?: string[];
}

const JOB_TABLE = 'src/pages/jobs/components/JobTable.tsx';
const widget = (name: string, key: keyof typeof FAB_LIST_TABLES): ConvertedTable => ({
  name,
  serverSet: `fabs/${FAB_LIST_TABLES[key].list}`,
  source: JOB_TABLE,
  shown: FAB_LIST_TABLES[key].columns,
  always: ['on_hold'],
});

const CONVERTED_TABLES: ConvertedTable[] = [
  {
    name: 'View All Fabs',
    serverSet: `fabs/${FAB_LIST_TABLES.viewAllFabs.list}`,
    source: 'src/pages/jobs/roles/sales/components/Table.tsx',
    shown: FAB_LIST_TABLES.viewAllFabs.columns,
    always: ['on_hold'],
  },
  { name: 'Job Status', serverSet: 'fabs/job_status', source: 'src/pages/jobs/roles/report/JobStatus.tsx' },
  { name: 'Manage Jobs', serverSet: 'jobs', source: 'src/pages/jobs/JobsSection.tsx' },
  // Both tabs (Need to Invoice, Invoiced) define their columns in the one file.
  { name: 'Need to Invoice', serverSet: 'jobs', source: 'src/pages/jobs/NeedToInvoicePage.tsx' },
  { name: 'Employees', serverSet: 'employees', source: 'src/pages/employers/components/employer.tsx' },
  widget('Pre-draft', 'preDraft'),
  widget('Resurfacing', 'resurfacing'),
  widget('Drafting', 'drafting'),
  widget('Revisions', 'revisions'),
  widget('SCT', 'sct'),
  widget('Templating', 'templating'),
  widget('Install Scheduled', 'installScheduled'),
  widget('CNC Programming', 'cnc'),
  widget('SlabSmith', 'slabSmith'),
  widget('Install to Schedule', 'installToSchedule'),
  widget('Cost of Stone', 'costOfStone'),
  {
    name: 'Cut List',
    serverSet: `fabs/${FAB_LIST_TABLES.cutList.list}`,
    source: 'src/pages/jobs/roles/production-coordinator/CutListTableWithCalculations.tsx',
  },
  {
    name: 'Shop Planning',
    serverSet: `fabs/${FAB_LIST_TABLES.shopPlanning.list}`,
    source: 'src/pages/shop/components/table.tsx',
  },
  {
    name: 'Shop Status',
    serverSet: `fabs/${FAB_LIST_TABLES.shopStatus.list}`,
    source: 'src/pages/shop/components/statustable.tsx',
  },
  {
    name: 'Resurfacing Status',
    serverSet: `fabs/${FAB_LIST_TABLES.shopResurfacing.list}`,
    source: 'src/pages/shop/components/resurface_table.tsx',
  },
];

/** The column ids a table can put in an export: what it shows, minus the UI-only columns. */
function exportableColumns(table: ConvertedTable): string[] {
  const defined = columnIdsIn(table.source);
  const shown = table.shown ? [...table.shown, ...(table.always ?? [])].filter((id) => defined.has(id)) : [...defined];
  return shown.filter((id) => !UI_ONLY_COLUMN_IDS.has(id));
}

describe('tables that export "All pages"', () => {
  it.each(CONVERTED_TABLES)('$name only shows columns the server can export', (table) => {
    const known = serverColumns[table.serverSet];
    expect(known, `the server has no column set called ${table.serverSet}`).toBeDefined();
    const columns = exportableColumns(table);
    expect(columns.length).toBeGreaterThan(0);
    expect(columns.filter((id) => !known.includes(id))).toEqual([]);
  });

  it('covers every FAB table that is set up for it', () => {
    const covered = new Set(CONVERTED_TABLES.map((table) => table.serverSet));
    const missing = Object.values(FAB_LIST_TABLES).filter((table) => !covered.has(`fabs/${table.list}`));
    expect(missing.map((table) => table.list)).toEqual([]);
  });

  it('notices a column the server does not know (the check is not vacuous)', () => {
    const known = serverColumns['fabs/templating'];
    expect(known).not.toContain('wj_time_minutes');
    expect(columnIdsIn(JOB_TABLE).has('wj_time_minutes')).toBe(true);
  });
});

describe('the copy of the server column snapshot', () => {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const candidates = [
    env.BACKEND_REPO,
    fromRoot('../backend'), // side-by-side worktrees
    fromRoot('../../Backend/alphagranite-backend'), // the usual checkout layout
  ].filter((path): path is string => !!path);
  const backendSnapshot = candidates
    .map((repo) => `${repo}/tests/snapshots/export_columns.json`)
    .find((path) => existsSync(path));

  it.skipIf(!backendSnapshot)('is identical to the backend snapshot', () => {
    expect(serverColumns).toEqual(JSON.parse(readFileSync(backendSnapshot!, 'utf8')));
  });
});
