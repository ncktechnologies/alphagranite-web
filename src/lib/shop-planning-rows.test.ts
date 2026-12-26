import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fromServerPayload } from './app-timezone';
import { SHOP_PLANNING_COLUMNS, shopPlanRows, type ShopPlanningColumnId } from './shop-planning-rows';

/**
 * Shop Planning: "All pages" (built by the server) must equal "Current page" (built here).
 *
 * The fixture holds what the server sent for one synthetic shop list: every page of
 * GET /fabs as JSON (`fabs`) and the "All pages" CSV (`csv`). This test builds the
 * table's rows and export cells from the JSON, exactly as the table does, and compares.
 * The backend's tests/test_shop_planning_export_postgres.py runs this same file against
 * a live export (SHOP_PLANNING_EXPORT_FILE) and records the fixture.
 */
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const file = env.SHOP_PLANNING_EXPORT_FILE
  ?? fileURLToPath(new URL('./fixtures/shop-planning-export.json', import.meta.url));
const recorded: { fabs: unknown[]; csv: string[][] } = JSON.parse(readFileSync(file, 'utf8'));

const COLUMN_IDS = Object.keys(SHOP_PLANNING_COLUMNS) as ShopPlanningColumnId[];

// The one intended difference: the server writes text a spreadsheet would run as a
// formula (starting with = + - @, and not a number) with a leading apostrophe.
const asServerWrites = (cell: string): string =>
  cell.length > 1 && /^[=+\-@]/.test(cell) && !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cell) ? `'${cell}` : cell;

/** The table's "Current page" export for these FABs: headings, then one line of cells per row. */
function currentPageExport(fabs: unknown[]): string[][] {
  // The app rewrites server timestamps to Chicago wall-clock before any page sees them.
  const rows = shopPlanRows(fromServerPayload(fabs) as never[]);
  return [
    COLUMN_IDS.map((id) => SHOP_PLANNING_COLUMNS[id][0]),
    ...rows.map((row) => COLUMN_IDS.map((id) => SHOP_PLANNING_COLUMNS[id][1](row))),
  ];
}

describe('Shop Planning export', () => {
  const built = currentPageExport(recorded.fabs);

  it('has the same headings, in the same order, as the server export', () => {
    expect(recorded.csv[0]).toEqual(built[0]);
  });

  it('has one row per FAB, in the same order', () => {
    expect(recorded.csv.length).toBe(recorded.fabs.length + 1);
    expect(recorded.csv.slice(1).map((cells) => cells[3])).toEqual(built.slice(1).map((cells) => cells[3]));
  });

  it('has the same cells as the server export', () => {
    expect(recorded.csv.slice(1)).toEqual(built.slice(1).map((cells) => cells.map(asServerWrites)));
  });
});

describe('the recorded Shop Planning fixture', () => {
  // Only the committed fixture is known to cover these cases; a live export may be filtered.
  const rows = env.SHOP_PLANNING_EXPORT_FILE ? [] : shopPlanRows(fromServerPayload(recorded.fabs) as never[]);
  const plansOf = (row: { _rawPlans: unknown[] }) => row._rawPlans.length;

  it.skipIf(!!env.SHOP_PLANNING_EXPORT_FILE)('covers FABs with no plan, one plan and several plans', () => {
    expect(rows.filter((row) => plansOf(row) === 0).length).toBeGreaterThan(3);
    expect(rows.filter((row) => plansOf(row) === 1).length).toBeGreaterThan(3);
    expect(rows.filter((row) => plansOf(row) > 1).length).toBeGreaterThan(3);
    // several plans but no cut plan, and a cut plan that is not scheduled yet
    expect(rows.some((row) => plansOf(row) > 1 && row.plan_id === 0)).toBe(true);
    expect(rows.some((row) => row.plan_id !== 0 && !row.scheduled_start_date)).toBe(true);
    expect(rows.some((row) => row.needs_shop_est_date)).toBe(true);
  });
});
