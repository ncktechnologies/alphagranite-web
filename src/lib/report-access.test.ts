import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { reportPermissionKey } from './report-access';

const routes = readFileSync('src/routing/app-routing-setup.tsx', 'utf8');

describe('reportPermissionKey', () => {
  it('knows the permission of a listed, a performance and an unlisted report', () => {
    expect(reportPermissionKey('/report/weekly-trends')).toBe('install_template_trends');
    expect(reportPermissionKey('/performance/redos/')).toBe('redos');
    expect(reportPermissionKey('/report/shop-status')).toBe('shop_status');
    expect(reportPermissionKey('/report')).toBeUndefined();
  });

  it('covers every report route', () => {
    const paths = [...routes.matchAll(/path=["'](\/(?:report|performance)\/[\w-]+)["']/g)].map((match) => match[1]);
    expect(paths.length).toBeGreaterThan(20);
    expect(paths.filter((path) => !reportPermissionKey(path))).toEqual([]);
  });

  it('keeps every report route inside the access check', () => {
    const guarded = routes.slice(routes.indexOf('<Route element={<ReportAccess />}>'), routes.indexOf('{/* End of reports */}'));
    const all = routes.match(/path=["']\/(?:report|performance)\/[\w-]+["']/g) ?? [];
    expect(guarded.match(/path=["']\/(?:report|performance)\/[\w-]+["']/g)).toHaveLength(all.length);
  });
});
