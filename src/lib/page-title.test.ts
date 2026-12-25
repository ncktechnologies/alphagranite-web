import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  formatPageTitle,
  pageTitleForRoute,
  recordLabel,
  resolveRouteTitle,
  ROUTE_TITLES,
} from './page-title';

describe('formatPageTitle', () => {
  it('puts the record first, then the page, then the product name', () => {
    expect(formatPageTitle({ record: 'FAB 15961', page: 'Drafting' })).toBe(
      'FAB 15961 – Drafting | Odyssey',
    );
    expect(formatPageTitle({ record: 'Job 21076', page: 'Job Details' })).toBe(
      'Job 21076 – Job Details | Odyssey',
    );
  });

  it('shows the page alone on list pages', () => {
    expect(formatPageTitle({ page: 'Shop Planning' })).toBe('Shop Planning | Odyssey');
  });

  it('falls back to the product name and tidies stray spaces', () => {
    expect(formatPageTitle()).toBe('Odyssey');
    expect(formatPageTitle({ record: '  ', page: null })).toBe('Odyssey');
    expect(formatPageTitle({ record: ' FAB  1 ', page: ' Employees ' })).toBe(
      'FAB 1 – Employees | Odyssey',
    );
  });
});

describe('recordLabel', () => {
  it('adds the job name so the tab says what is open', () => {
    expect(recordLabel('fab', 15961, 'Smith Kitchen')).toBe('FAB 15961 · Smith Kitchen');
    expect(recordLabel('job', '21076-A', '12 Oak Street')).toBe('Job 21076-A · 12 Oak Street');
  });

  it('leaves out what is not known', () => {
    expect(recordLabel('fab', 15961)).toBe('FAB 15961');
    expect(recordLabel('job', null, 'Smith Kitchen')).toBe('Job · Smith Kitchen');
    expect(recordLabel('job', null, '')).toBe('');
  });
});

describe('resolveRouteTitle', () => {
  it('finds list pages', () => {
    expect(resolveRouteTitle('/shop')).toEqual({ page: 'Shop Planning' });
    expect(resolveRouteTitle('/sales/')).toEqual({ page: 'View All Fabs' });
    expect(resolveRouteTitle('/')).toEqual({ page: 'Dashboard' });
  });

  it('reads the record id from detail routes', () => {
    expect(resolveRouteTitle('/job/draft/15961')).toEqual({
      page: 'Drafting',
      record: { kind: 'fab', id: '15961' },
    });
    expect(resolveRouteTitle('/shop/fab/42')).toEqual({
      page: 'Shop Status',
      record: { kind: 'fab', id: '42' },
    });
    expect(resolveRouteTitle('/jobs/7/installer/timer')).toEqual({
      page: 'Installer Timer',
      record: { kind: 'job', id: '7' },
    });
  });

  it('prefers a fixed route over one with a parameter', () => {
    expect(resolveRouteTitle('/sales/new-fab-id')).toEqual({ page: 'New FAB' });
    expect(resolveRouteTitle('/sales/edit/9')).toEqual({
      page: 'Edit FAB',
      record: { kind: 'fab', id: '9' },
    });
  });

  it('uses the SlabSmith spelling', () => {
    expect(resolveRouteTitle('/job/slab-smith')?.page).toBe('SlabSmith');
  });

  it('returns null for an unknown path', () => {
    expect(resolveRouteTitle('/nowhere/at/all')).toBeNull();
  });
});

describe('pageTitleForRoute', () => {
  it('shows the FAB id straight away and adds the job name once loaded', () => {
    expect(pageTitleForRoute('/job/draft/15961')).toBe('FAB 15961 – Drafting | Odyssey');
    expect(pageTitleForRoute('/job/draft/15961', { number: 15961, name: 'Smith Kitchen' })).toBe(
      'FAB 15961 · Smith Kitchen – Drafting | Odyssey',
    );
  });

  it('shows the job number, never the id from the URL', () => {
    expect(pageTitleForRoute('/job/details/881')).toBe('Job Details | Odyssey');
    expect(pageTitleForRoute('/job/details/881', { number: '21076', name: 'Oak Street' })).toBe(
      'Job 21076 · Oak Street – Job Details | Odyssey',
    );
  });

  it('lets a page replace the record or the page name', () => {
    expect(pageTitleForRoute('/departments/3', null, { record: 'Fabrication' })).toBe(
      'Fabrication – Department | Odyssey',
    );
    expect(pageTitleForRoute('/report/completed-work', null, { page: 'Drafting Completed' })).toBe(
      'Drafting Completed | Odyssey',
    );
  });

  it('falls back to the product name for an unknown path', () => {
    expect(pageTitleForRoute('/nowhere')).toBe('Odyssey');
  });
});

describe('route coverage', () => {
  const routing = readFileSync(
    fileURLToPath(new URL('../routing/app-routing-setup.tsx', import.meta.url)),
    'utf8',
  ).replace(/\{\/\*[\s\S]*?\*\/\}/g, ''); // routes that are commented out don't count
  const routePaths = [...routing.matchAll(/<Route\s[^>]*?path=(?:"([^"]+)"|'([^']+)')/g)]
    .map((match) => match[1] ?? match[2])
    .filter((path) => !path.includes('*'));

  it('reads the routes from the routing file', () => {
    expect(routePaths.length).toBeGreaterThan(80);
  });

  it.each([...new Set(routePaths)])('has a title for %s', (path) => {
    const sample = path.replace(/:[A-Za-z_]+/g, '123');
    expect(resolveRouteTitle(sample)).not.toBeNull();
  });

  it('has no duplicate rules', () => {
    const paths = ROUTE_TITLES.map((rule) => rule.path);
    expect(new Set(paths).size).toBe(paths.length);
  });
});
