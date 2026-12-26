import { describe, expect, it } from 'vitest';
import {
  activeAuditFilterCount,
  auditContextRows,
  auditCsvUrl,
  auditDiffRows,
  auditFilterParams,
  auditListParams,
  EMPTY_AUDIT_FILTERS,
  fieldLabel,
  formatAuditTime,
  formatAuditValue,
  humanize,
  operationLabel,
  tableLabel,
} from './audit-log';

const filters = (overrides = {}) => ({ ...EMPTY_AUDIT_FILTERS, ...overrides });

describe('auditFilterParams', () => {
  it('asks only for recorded changes when nothing is filtered', () => {
    expect(auditFilterParams(filters())).toEqual({ entry_type: 'change' });
  });

  it('includes the raw request log only when asked', () => {
    expect(auditFilterParams(filters({ includeRequests: true }))).toEqual({});
  });

  it('sends each filter under the name the API expects', () => {
    expect(
      auditFilterParams(
        filters({
          search: '  customer sink ',
          userId: '12',
          department: 'Shop',
          operation: 'fab_hold',
          table: 'fabs',
          recordId: ' 14945 ',
          fabId: '14945',
        }),
      ),
    ).toEqual({
      search: 'customer sink',
      user_id: '12',
      department: 'Shop',
      operations: 'fab_hold',
      table: 'fabs',
      record_id: '14945',
      fab_id: '14945',
      entry_type: 'change',
    });
  });

  it('leaves out "all" choices and ids that are not whole numbers', () => {
    expect(
      auditFilterParams(filters({ userId: 'all', department: 'all', recordId: 'abc', fabId: '-4', search: '   ' })),
    ).toEqual({ entry_type: 'change' });
    expect(auditFilterParams(filters({ recordId: '12.5', fabId: '0' }))).toEqual({ entry_type: 'change' });
  });

  it('sends whole days for the date range, and one day when only one date is picked', () => {
    const range = auditFilterParams(filters({ from: new Date(2026, 11, 1), to: new Date(2026, 11, 20) }));
    expect(range).toMatchObject({ start_date: '2026-12-01', end_date: '2026-12-20' });
    const single = auditFilterParams(filters({ from: new Date(2026, 11, 5) }));
    expect(single).toMatchObject({ start_date: '2026-12-05', end_date: '2026-12-05' });
  });

  it('maps the sorted column to the API sort name', () => {
    expect(auditFilterParams(filters(), { id: 'timestamp', desc: false })).toMatchObject({
      sort_by: 'created_at',
      sort_dir: 'asc',
    });
    expect(auditFilterParams(filters(), { id: 'user', desc: true })).toMatchObject({ sort_by: 'user', sort_dir: 'desc' });
    expect(auditFilterParams(filters(), { id: 'summary', desc: false })).toMatchObject({ sort_by: 'message' });
  });

  it('ignores a column the API cannot sort by', () => {
    const params = auditFilterParams(filters(), { id: 'expander', desc: true });
    expect(params).not.toHaveProperty('sort_by');
    expect(params).not.toHaveProperty('sort_dir');
  });
});

describe('auditListParams', () => {
  it('adds the page to the filters', () => {
    expect(auditListParams(filters({ department: 'CAD' }), null, 3, 50)).toEqual({
      department: 'CAD',
      entry_type: 'change',
      page: '3',
      page_size: '50',
    });
  });

  it('never asks for a page before the first', () => {
    expect(auditListParams(filters(), null, 0, 25).page).toBe('1');
  });
});

describe('auditCsvUrl', () => {
  it('exports every row matching the filters and sort, with no paging', () => {
    const url = auditCsvUrl('https://api.example.com/', filters({ department: 'Shop', search: 'on hold' }), {
      id: 'timestamp',
      desc: true,
    });
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://api.example.com/api/v1/audit-trails');
    expect(Object.fromEntries(parsed.searchParams)).toEqual({
      department: 'Shop',
      search: 'on hold',
      entry_type: 'change',
      sort_by: 'created_at',
      sort_dir: 'desc',
      format: 'csv',
    });
  });

  it('works when the API is served from the same origin', () => {
    expect(auditCsvUrl('', filters())).toBe('/api/v1/audit-trails?entry_type=change&format=csv');
  });
});

describe('activeAuditFilterCount', () => {
  it('is zero for the default view', () => {
    expect(activeAuditFilterCount(filters())).toBe(0);
  });

  it('counts a date range once and the request-log switch as a filter', () => {
    expect(
      activeAuditFilterCount(
        filters({ department: 'Shop', from: new Date(2026, 11, 1), to: new Date(2026, 11, 2), includeRequests: true }),
      ),
    ).toBe(3);
  });
});

describe('names', () => {
  it('humanizes snake case and keeps shop words right', () => {
    expect(humanize('shop_date_schedule')).toBe('Shop date schedule');
    expect(humanize('fab_id')).toBe('FAB ID');
    expect(humanize('slab_smith_approved')).toBe('SlabSmith approved');
    expect(humanize('')).toBe('');
  });

  it('names actions the way staff say them', () => {
    expect(operationLabel('fab_hold')).toBe('Put on hold');
    expect(operationLabel('fab_release')).toBe('Released from hold');
    expect(operationLabel('fab_stage_change')).toBe('Stage changed');
    expect(operationLabel('shop_plan_create')).toBe('Shop plan added');
    expect(operationLabel('UPDATE')).toBe('Edited');
    expect(operationLabel('something_new')).toBe('Something new');
    expect(operationLabel(null)).toBe('—');
  });

  it('marks raw request rows as requests', () => {
    expect(operationLabel('PATCH', 'request')).toBe('Request (PATCH)');
    expect(operationLabel('DELETE', 'request')).toBe('Request (DELETE)');
    expect(operationLabel('DELETE', 'change')).toBe('Deleted');
  });

  it('names areas and fields', () => {
    expect(tableLabel('fabs')).toBe('FAB');
    expect(tableLabel('shop_cut_plans')).toBe('Shop plan');
    expect(tableLabel('business_jobs')).toBe('Job');
    expect(tableLabel('sink_logs')).toBe('Sink logs');
    expect(tableLabel(undefined)).toBe('—');
    expect(fieldLabel('total_sqft')).toBe('Total sq ft');
    expect(fieldLabel('current_stage')).toBe('Stage');
    expect(fieldLabel('template_received')).toBe('Template received');
  });
});

describe('formatAuditValue', () => {
  it('shows empty values as a dash and yes/no for checkboxes', () => {
    expect(formatAuditValue(null)).toBe('—');
    expect(formatAuditValue(undefined)).toBe('—');
    expect(formatAuditValue('')).toBe('—');
    expect(formatAuditValue(true)).toBe('Yes');
    expect(formatAuditValue(false)).toBe('No');
    expect(formatAuditValue(0)).toBe('0');
  });

  it('formats dates, with the time only when there is one', () => {
    expect(formatAuditValue('2026-12-20T14:05:00')).toBe('20 Dec 2026, 2:05 PM');
    expect(formatAuditValue('2026-12-20T00:00:00')).toBe('20 Dec 2026');
    expect(formatAuditValue('2026-12-20')).toBe('20 Dec 2026');
  });

  it('names stages only in stage fields', () => {
    expect(formatAuditValue('sales_ct', 'current_stage')).toBe('SCT');
    expect(formatAuditValue('pre_draft_review', 'next_stage')).toBe('Pre-Draft Review');
    expect(formatAuditValue('slab_smith_request', 'current_stage')).toBe('SlabSmith');
    expect(formatAuditValue('sales_ct', 'notes')).toBe('sales_ct');
  });

  it('keeps plain text and joins lists', () => {
    expect(formatAuditValue('Waiting on customer sink')).toBe('Waiting on customer sink');
    expect(formatAuditValue(['Measured twice', 'Rush'])).toBe('Measured twice, Rush');
    expect(formatAuditValue([])).toBe('—');
    expect(formatAuditValue({ a: 1 })).toBe('{"a":1}');
  });
});

describe('names of the work recorded since the CAD, SCT and shop areas were added', () => {
  it.each([
    ['drafting_submit', 'Drafting submitted'],
    ['sct_revision_request', 'Revision requested by SCT'],
    ['cnc_complete', 'CNC programming completed'],
    ['wj_scheduling_update', 'WJ schedule changed'],
    ['timer_pause', 'Timer paused'],
    ['file_remove', 'File removed'],
  ])('action %s', (operation, label) => expect(operationLabel(operation)).toBe(label));

  it.each([
    ['sales_cts', 'SCT'],
    ['slab_smiths', 'SlabSmith'],
    ['resurface_schedulings', 'Resurfacing'],
    ['installer_job_timer', 'Install timer'],
    ['job_technician_workflows', 'Work time'],
  ])('area %s', (table, label) => expect(tableLabel(table)).toBe(label));
});

describe('auditDiffRows', () => {
  it('builds the before/after table', () => {
    expect(
      auditDiffRows([
        { field: 'total_sqft', old: 40, new: 55.5 },
        { field: 'current_stage', old: 'drafting', new: 'sales_ct' },
        { field: 'notes', old: null, new: 'Rush' },
      ]),
    ).toEqual([
      { field: 'total_sqft', label: 'Total sq ft', before: '40', after: '55.5' },
      { field: 'current_stage', label: 'Stage', before: 'Drafting', after: 'SCT' },
      { field: 'notes', label: 'Notes', before: '—', after: 'Rush' },
    ]);
  });

  it('names a FAB status instead of showing 1 and 0', () => {
    expect(auditDiffRows([{ field: 'status_id', old: 1, new: 0 }], 'fabs')).toEqual([
      { field: 'status_id', label: 'Status', before: 'Active', after: 'On hold' },
    ]);
    expect(auditDiffRows([{ field: 'status_id', old: 1, new: 0 }], 'jobs')[0].after).toBe('0');
    expect(auditDiffRows([{ field: 'status_id', old: 1, new: 0 }])[0].after).toBe('0');
  });

  it('shows the name the API sends instead of an id', () => {
    expect(
      auditDiffRows([{ field: 'drafter_id', old: null, new: 12, new_text: 'Dana Reed' }], 'draftings'),
    ).toEqual([{ field: 'drafter_id', label: 'Drafter', before: '—', after: 'Dana Reed' }]);
  });

  it('tells a FAB column from the same column of the changed record', () => {
    const labels = auditDiffRows([
      { field: 'notes', old: null, new: 'a' },
      { field: 'fab_total_sqft', old: 1, new: 2 },
    ]).map((row) => row.label);
    expect(labels).toEqual(['Notes', 'FAB: Total sq ft']);
  });

  it('is empty when the entry lists no changes', () => {
    expect(auditDiffRows(null)).toEqual([]);
    expect(auditDiffRows(undefined)).toEqual([]);
  });
});

describe('auditContextRows', () => {
  it('lists what was saved with the entry and skips blanks', () => {
    expect(auditContextRows({ reason: 'Waiting on customer sink', current_stage: 'drafting', other: null })).toEqual([
      { label: 'Reason', value: 'Waiting on customer sink' },
      { label: 'Stage', value: 'Drafting' },
    ]);
    expect(auditContextRows(null)).toEqual([]);
  });

  it('prefers the readable text of an id', () => {
    expect(auditContextRows({ timer_person_id: 4 }, { timer_person_id: 'Chris Lane' })).toEqual([
      { label: 'Whose timer', value: 'Chris Lane' },
    ]);
  });
});

describe('formatAuditTime', () => {
  it('formats a server timestamp and survives a bad one', () => {
    expect(formatAuditTime('2026-12-20T14:05:09')).toBe('20 Dec 2026, 2:05:09 PM');
    expect(formatAuditTime('not a date')).toBe('—');
    expect(formatAuditTime(null)).toBe('—');
  });
});
