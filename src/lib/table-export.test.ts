import { describe, expect, it } from 'vitest';
import {
  exportAllParams,
  errorDetailFromBody,
  exportErrorMessage,
  exportUrl,
  filenameFromDisposition,
  headerValue,
  isServerSortable,
  rowCountLabel,
  serverSortParams,
  skippedColumnsNote,
} from './table-export';

const SORT_KEYS = { job_no: 'job_no', sct_completed: 'sct_completed_date' };
const COLUMNS = [
  { id: 'fab_id', header: 'FAB ID' },
  { id: 'job_no', header: 'JOB NO' },
  { id: 'fab_info', header: 'FAB INFO, "full"' },
];

describe('serverSortParams', () => {
  it('sends the server name of the sorted column and its direction', () => {
    expect(serverSortParams([{ id: 'job_no', desc: false }], SORT_KEYS)).toEqual({ sort_by: 'job_no', sort_dir: 'asc' });
    expect(serverSortParams([{ id: 'sct_completed', desc: true }], SORT_KEYS)).toEqual({
      sort_by: 'sct_completed_date',
      sort_dir: 'desc',
    });
  });

  it('sends nothing when there is no sort, so the list keeps its own order', () => {
    expect(serverSortParams([], SORT_KEYS)).toEqual({});
    expect(serverSortParams(undefined, SORT_KEYS)).toEqual({});
  });

  it('never sends a column the server cannot sort', () => {
    expect(serverSortParams([{ id: 'fab_info', desc: true }], SORT_KEYS)).toEqual({});
    expect(serverSortParams([{ id: 'constructor', desc: true }], SORT_KEYS)).toEqual({});
  });

  it('uses the first sort only', () => {
    expect(
      serverSortParams([{ id: 'job_no', desc: true }, { id: 'sct_completed', desc: false }], SORT_KEYS),
    ).toEqual({ sort_by: 'job_no', sort_dir: 'desc' });
  });
});

describe('isServerSortable', () => {
  it('is true only for columns in the list', () => {
    expect(isServerSortable('job_no', SORT_KEYS)).toBe(true);
    expect(isServerSortable('fab_info', SORT_KEYS)).toBe(false);
    expect(isServerSortable('toString', SORT_KEYS)).toBe(false);
    expect(isServerSortable(undefined, SORT_KEYS)).toBe(false);
  });
});

describe('exportAllParams', () => {
  it('keeps the filters and sort, drops paging, and adds the columns on screen', () => {
    const params = exportAllParams(
      { skip: 50, limit: 25, status_id: 1, search: 'smith', type: 'job_name', sort_by: 'job_no', sort_dir: 'desc' },
      COLUMNS,
      { list: 'view_all_fabs' },
    );
    expect(params).toEqual({
      status_id: 1,
      search: 'smith',
      type: 'job_name',
      sort_by: 'job_no',
      sort_dir: 'desc',
      list: 'view_all_fabs',
      format: 'csv',
      scope: 'all',
      columns: 'fab_id,job_no,fab_info',
      headers: '["FAB ID","JOB NO","FAB INFO, \\"full\\""]',
    });
  });

  it('keeps false and 0 filters but drops empty ones', () => {
    const params = exportAllParams({ status_id: 0, need_to_invoice: false, search: '', fab_type: undefined, x: null }, COLUMNS);
    expect(params.status_id).toBe(0);
    expect(params.need_to_invoice).toBe(false);
    expect('search' in params).toBe(false);
    expect('fab_type' in params).toBe(false);
    expect('x' in params).toBe(false);
  });

  it('cannot be turned into a page export by the list params', () => {
    const params = exportAllParams({ scope: 'page', format: 'json', page: 3, page_size: 10 }, COLUMNS);
    expect(params.scope).toBe('all');
    expect(params.format).toBe('csv');
    expect('page' in params).toBe(false);
    expect('page_size' in params).toBe(false);
  });
});

describe('exportUrl', () => {
  it('builds an encoded URL under the API base', () => {
    const url = exportUrl('https://api.example.test/api/v1/', '/fabs', {
      format: 'csv',
      scope: 'all',
      search: 'Smith & Sons',
      headers: '["FAB ID","JOB NO"]',
    });
    expect(url).toBe(
      'https://api.example.test/api/v1/fabs?format=csv&scope=all&search=Smith%20%26%20Sons&headers=%5B%22FAB%20ID%22%2C%22JOB%20NO%22%5D',
    );
    expect(new URL(url).searchParams.get('headers')).toBe('["FAB ID","JOB NO"]');
  });

  it('repeats the key for a list of values', () => {
    expect(exportUrl('/api/v1', 'jobs', { status_id: [1, 3] })).toBe('/api/v1/jobs?status_id=1&status_id=3');
  });

  it('has no question mark without params', () => {
    expect(exportUrl('/api/v1', '/jobs', {})).toBe('/api/v1/jobs');
  });
});

describe('filenameFromDisposition', () => {
  it('reads the name the server sent', () => {
    expect(filenameFromDisposition('attachment; filename="view-all-fabs.csv"', 'export')).toBe('view-all-fabs.csv');
    expect(filenameFromDisposition("attachment; filename*=UTF-8''jobs%20all.csv", 'export')).toBe('jobs all.csv');
  });

  it('falls back to the table name', () => {
    expect(filenameFromDisposition(null, 'jobs')).toBe('jobs.csv');
    expect(filenameFromDisposition('attachment', 'jobs.csv')).toBe('jobs.csv');
  });
});

describe('skippedColumnsNote', () => {
  it('names the left-out columns by their headings', () => {
    expect(skippedColumnsNote('fab_info,made_up', COLUMNS)).toBe('FAB INFO, "full", made_up');
  });

  it('is null when every column was exported', () => {
    expect(skippedColumnsNote(null, COLUMNS)).toBeNull();
    expect(skippedColumnsNote('', COLUMNS)).toBeNull();
  });
});

describe('rowCountLabel', () => {
  it('reads the row count', () => {
    expect(rowCountLabel('1203')).toBe('1,203 rows');
    expect(rowCountLabel('1')).toBe('1 row');
    expect(rowCountLabel('0')).toBe('0 rows');
  });

  it('is null when missing or not a number', () => {
    expect(rowCountLabel(null)).toBeNull();
    expect(rowCountLabel('many')).toBeNull();
  });
});

describe('exportErrorMessage', () => {
  it('shows the reason the server gave', () => {
    expect(exportErrorMessage(400, 'This export has 60,000 rows, which is more than the 50,000 row limit.')).toContain(
      '50,000 row limit',
    );
  });

  it('explains sign-in and permission problems in plain words', () => {
    expect(exportErrorMessage(401, undefined)).toMatch(/Sign in again/);
    expect(exportErrorMessage(403, undefined)).toMatch(/permission/);
    expect(exportErrorMessage(500, { any: 'thing' })).toMatch(/try again/);
  });
});

describe('errorDetailFromBody', () => {
  it('reads the reason out of an error response', () => {
    expect(errorDetailFromBody('{"detail":"Unknown list \'nope\'."}')).toBe("Unknown list 'nope'.");
    expect(errorDetailFromBody('{"message":"Not allowed"}')).toBe('Not allowed');
  });

  it('gives nothing when the body is not a JSON error', () => {
    expect(errorDetailFromBody('<html>Bad gateway</html>')).toBeUndefined();
    expect(errorDetailFromBody('')).toBeUndefined();
    expect(errorDetailFromBody('null')).toBeUndefined();
  });
});

describe('headerValue', () => {
  it('finds a response header whatever its case', () => {
    const headers = { 'x-export-row-count': '1203', 'Content-Disposition': 'attachment; filename="jobs.csv"' };
    expect(headerValue(headers, 'X-Export-Row-Count')).toBe('1203');
    expect(headerValue(headers, 'content-disposition')).toBe('attachment; filename="jobs.csv"');
  });

  it('is null when the header is missing or not text', () => {
    expect(headerValue({ 'x-export-row-count': 12 }, 'X-Export-Row-Count')).toBe('12');
    expect(headerValue({}, 'X-Export-Row-Count')).toBeNull();
    expect(headerValue(undefined, 'X-Export-Row-Count')).toBeNull();
  });
});
