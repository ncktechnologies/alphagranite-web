import { describe, expect, it } from 'vitest';
import {
  SCT_SALES_PERSON_PREFERENCE,
  defaultFilterAction,
  isPreferenceKey,
  pageSizePreferenceKey,
  pageSizeToApply,
  parsePageSizePreference,
  parseSalesPersonPreference,
  resolveInitialValue,
  salesPersonFilterForPreference,
  salesPersonPreferenceForFilter,
} from './preferences';

describe('preference keys', () => {
  it('builds a valid key for every table id', () => {
    expect(pageSizePreferenceKey('view-all-fabs-table')).toBe('table.view-all-fabs-table.page_size');
    expect(pageSizePreferenceKey('Job Status Table')).toBe('table.job-status-table.page_size');
    expect(isPreferenceKey(pageSizePreferenceKey('Job Status Table'))).toBe(true);
    expect(isPreferenceKey(SCT_SALES_PERSON_PREFERENCE)).toBe(true);
  });

  it('rejects keys the API would refuse', () => {
    expect(isPreferenceKey('Bad Key')).toBe(false);
    expect(isPreferenceKey('.leading-dot')).toBe(false);
    expect(isPreferenceKey('a'.repeat(101))).toBe(false);
  });
});

describe('resolveInitialValue', () => {
  it('uses what is kept for this tab over a saved preference', () => {
    expect(resolveInitialValue({ stored: 'Sam Lee', preference: 'Jane Smith', fallback: 'all' })).toBe('Sam Lee');
    // "All" chosen in this tab is a choice too: it is not replaced by the saved default.
    expect(resolveInitialValue({ stored: 'all', preference: 'Jane Smith', fallback: 'all' })).toBe('all');
  });

  it('uses the saved preference when nothing is kept for this tab', () => {
    expect(resolveInitialValue({ stored: undefined, preference: 'Jane Smith', fallback: 'all' })).toBe('Jane Smith');
    expect(resolveInitialValue({ preference: 50, fallback: 25 })).toBe(50);
  });

  it('falls back to the built-in default', () => {
    expect(resolveInitialValue({ fallback: 25 })).toBe(25);
    expect(resolveInitialValue({ stored: null, preference: null, fallback: 'all' })).toBe('all');
  });
});

describe('parsePageSizePreference', () => {
  it('accepts a page size the table offers', () => {
    expect(parsePageSizePreference(50)).toBe(50);
    expect(parsePageSizePreference('100')).toBe(100);
  });

  it('ignores anything else', () => {
    expect(parsePageSizePreference(37)).toBeNull();
    expect(parsePageSizePreference(0)).toBeNull();
    expect(parsePageSizePreference('lots')).toBeNull();
    expect(parsePageSizePreference('')).toBeNull();
    expect(parsePageSizePreference(null)).toBeNull();
    expect(parsePageSizePreference({ size: 50 })).toBeNull();
    expect(parsePageSizePreference(50, [10, 20])).toBeNull();
  });
});

describe('default salesperson', () => {
  const people = [
    { id: 21, name: 'Jane Smith' },
    { id: 22, name: 'Sam Lee' },
  ];

  it('saves the person shown in the filter, with their id', () => {
    expect(salesPersonPreferenceForFilter('Jane Smith', people)).toEqual({ id: 21, name: 'Jane Smith' });
    expect(salesPersonPreferenceForFilter('no_sales_person', people)).toEqual({ id: null, name: 'no_sales_person' });
  });

  it('has nothing to save for "All"', () => {
    expect(salesPersonPreferenceForFilter('all', people)).toBeNull();
    expect(salesPersonPreferenceForFilter(undefined, people)).toBeNull();
  });

  it('reads a saved default back into the filter value', () => {
    const saved = parseSalesPersonPreference({ id: 21, name: 'Jane Smith' });
    expect(salesPersonFilterForPreference(saved, people)).toBe('Jane Smith');
    expect(salesPersonFilterForPreference(parseSalesPersonPreference('Sam Lee'), people)).toBe('Sam Lee');
    expect(salesPersonFilterForPreference(parseSalesPersonPreference({ name: 'no_sales_person' }), people)).toBe(
      'no_sales_person',
    );
  });

  it('still finds a person who was renamed', () => {
    const saved = parseSalesPersonPreference({ id: 21, name: 'Jane Doe' });
    expect(salesPersonFilterForPreference(saved, people)).toBe('Jane Smith');
  });

  it('drops a default for someone no longer in the list', () => {
    const saved = parseSalesPersonPreference({ id: 99, name: 'Gone Person' });
    expect(salesPersonFilterForPreference(saved, people)).toBeNull();
  });

  it('uses the saved name until the list has loaded', () => {
    const saved = parseSalesPersonPreference({ id: 21, name: 'Jane Smith' });
    expect(salesPersonFilterForPreference(saved, [])).toBe('Jane Smith');
  });

  it('treats an unreadable value as not set', () => {
    expect(parseSalesPersonPreference(null)).toBeNull();
    expect(parseSalesPersonPreference(42)).toBeNull();
    expect(parseSalesPersonPreference({ id: 3 })).toBeNull();
    expect(parseSalesPersonPreference('  ')).toBeNull();
    expect(salesPersonFilterForPreference(null, people)).toBeNull();
  });
});

describe('defaultFilterAction', () => {
  it('offers to save a choice that is not the default yet', () => {
    expect(defaultFilterAction('Jane Smith', null)).toBe('set');
    expect(defaultFilterAction('Jane Smith', 'Sam Lee')).toBe('set');
  });

  it('marks the saved default when it is showing', () => {
    expect(defaultFilterAction('Jane Smith', 'Jane Smith')).toBe('is-default');
  });

  it('offers to clear the default from "All"', () => {
    expect(defaultFilterAction('all', 'Jane Smith')).toBe('clear');
    expect(defaultFilterAction(undefined, 'Jane Smith')).toBe('clear');
  });

  it('shows nothing when "All" is showing and nothing is saved', () => {
    expect(defaultFilterAction('all', null)).toBe('none');
  });
});

describe('pageSizeToApply', () => {
  it('switches a freshly opened table to the saved page size', () => {
    expect(pageSizeToApply({ saved: 50, current: 25, keptForTab: false })).toBe(50);
    expect(pageSizeToApply({ saved: '100', current: 25, keptForTab: false })).toBe(100);
  });

  it('leaves the table alone when the size kept for this tab is on screen', () => {
    expect(pageSizeToApply({ saved: 50, current: 10, keptForTab: true })).toBeNull();
  });

  it('leaves the table alone when nothing usable is saved or it already matches', () => {
    expect(pageSizeToApply({ saved: null, current: 25, keptForTab: false })).toBeNull();
    expect(pageSizeToApply({ saved: 37, current: 25, keptForTab: false })).toBeNull();
    expect(pageSizeToApply({ saved: 25, current: 25, keptForTab: false })).toBeNull();
  });
});
