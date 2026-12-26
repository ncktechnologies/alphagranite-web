import { describe, expect, it, vi } from 'vitest';
import { loadAllPages } from './load-all-pages';

const listOf = (count: number) => Array.from({ length: count }, (_, index) => ({ id: index + 1 }));
const pager = (all: { id: number }[]) =>
  vi.fn(async (skip: number, limit: number) => ({ rows: all.slice(skip, skip + limit), total: all.length }));

describe('loadAllPages', () => {
  it('loads a list that fits on one page with a single request', async () => {
    const fetchPage = pager(listOf(40));
    const result = await loadAllPages(fetchPage, { pageSize: 100 });
    expect(result.rows).toHaveLength(40);
    expect(result.total).toBe(40);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith(0, 100);
  });

  it('keeps asking until it has every row, not just the first page', async () => {
    const fetchPage = pager(listOf(250));
    const result = await loadAllPages(fetchPage, { pageSize: 100 });
    expect(result.rows.map((row) => row.id)).toEqual(listOf(250).map((row) => row.id));
    expect(fetchPage.mock.calls).toEqual([[0, 100], [100, 100], [200, 100]]);
  });

  it('stops at a page boundary without an extra request', async () => {
    const fetchPage = pager(listOf(200));
    await loadAllPages(fetchPage, { pageSize: 100 });
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('stops when a page comes back empty, even if the total says there is more', async () => {
    const fetchPage = vi.fn(async (skip: number) => ({ rows: skip === 0 ? listOf(100) : [], total: 500 }));
    const result = await loadAllPages(fetchPage, { pageSize: 100 });
    expect(result.rows).toHaveLength(100);
    expect(result.total).toBe(100);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('keeps one copy of a row that moved between pages while loading', async () => {
    const pages = [[{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }]];
    const fetchPage = vi.fn(async (skip: number) => ({ rows: pages[skip / 2] ?? [], total: 4 }));
    const result = await loadAllPages(fetchPage, { pageSize: 2, keyOf: (row) => row.id });
    expect(result.rows).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(result.total).toBe(3);
  });

  it('never loads more than the row limit', async () => {
    const fetchPage = pager(listOf(1000));
    const result = await loadAllPages(fetchPage, { pageSize: 100, maxRows: 300 });
    expect(result.rows).toHaveLength(300);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it('lets a failed request fail the whole load', async () => {
    const fetchPage = vi.fn(async (skip: number) => {
      if (skip > 0) throw new Error('offline');
      return { rows: listOf(100), total: 300 };
    });
    await expect(loadAllPages(fetchPage, { pageSize: 100 })).rejects.toThrow('offline');
  });
});

describe('pagedListOf', () => {
  it('reads the rows and total out of the API wrapper', async () => {
    const { pagedListOf } = await import('./load-all-pages');
    expect(pagedListOf({ success: true, data: { data: [{ id: 1 }], total: 240, page: 1 } })).toEqual({
      rows: [{ id: 1 }],
      total: 240,
    });
  });

  it('reads a list answered as { data: [...], total }', async () => {
    const { pagedListOf } = await import('./load-all-pages');
    expect(pagedListOf({ data: [{ id: 1 }, { id: 2 }], total: 7 })).toEqual({ rows: [{ id: 1 }, { id: 2 }], total: 7 });
  });

  it('treats a bare array, or nothing, as the whole list', async () => {
    const { pagedListOf } = await import('./load-all-pages');
    expect(pagedListOf([{ id: 1 }])).toEqual({ rows: [{ id: 1 }], total: 1 });
    expect(pagedListOf(undefined)).toEqual({ rows: [], total: 0 });
    expect(pagedListOf({ data: {} })).toEqual({ rows: [], total: 0 });
  });
});

describe('wholeList', () => {
  const request = (skip: number, limit: number) => ({ url: '/list', method: 'get' as const, params: { skip, limit, drafter_id: 4 } });

  it('asks for page after page and answers in the shape of one page', async () => {
    const { wholeList } = await import('./load-all-pages');
    const all = listOf(230);
    const baseQuery = vi.fn(async ({ params }: { params: Record<string, unknown> }) => ({
      data: { success: true, data: { data: all.slice(Number(params.skip), Number(params.skip) + Number(params.limit)), total: all.length } },
    }));
    const result = await wholeList<{ id: number }>(baseQuery, request);
    expect(baseQuery.mock.calls.map(([call]) => call.params)).toEqual([
      { skip: 0, limit: 100, drafter_id: 4 },
      { skip: 100, limit: 100, drafter_id: 4 },
      { skip: 200, limit: 100, drafter_id: 4 },
    ]);
    expect(result).toEqual({ data: { data: all, total: 230, page: 1, per_page: 230 } });
  });

  it('answers with the request error when a page fails', async () => {
    const { wholeList } = await import('./load-all-pages');
    const error = { status: 500, data: 'boom' };
    const baseQuery = vi.fn(async ({ params }: { params: Record<string, unknown> }) =>
      params.skip === 0 ? { data: { data: { data: listOf(100), total: 300 } } } : { error },
    );
    expect(await wholeList<{ id: number }>(baseQuery, request)).toEqual({ error });
  });
});
