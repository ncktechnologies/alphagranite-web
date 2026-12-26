/**
 * Loading a whole list from an endpoint that hands it out a page at a time.
 *
 * Some tables sort, filter and export in the browser, so they need every row, but
 * their endpoints return 100 rows unless asked for more: the table then silently
 * showed only the first 100. This asks for page after page until it has them all.
 */
export interface LoadedPage<T> {
  rows: T[];
  /** How many rows the list has in all, as the endpoint reports it. */
  total: number;
}

export interface LoadAllOptions<T> {
  /** Rows per request. */
  pageSize?: number;
  /** A row's identity; a row seen twice (the list changed while loading) is kept once. */
  keyOf?: (row: T) => unknown;
  /** Safety stop for a list that keeps growing or an endpoint that misreports its total. */
  maxRows?: number;
}

export async function loadAllPages<T>(
  fetchPage: (skip: number, limit: number) => Promise<LoadedPage<T>>,
  { pageSize = 100, keyOf, maxRows = 50_000 }: LoadAllOptions<T> = {},
): Promise<LoadedPage<T>> {
  const rows: T[] = [];
  const seen = new Set<unknown>();
  let skip = 0;
  while (skip < maxRows) {
    const page = await fetchPage(skip, pageSize);
    for (const row of page.rows) {
      const key = keyOf ? keyOf(row) : row;
      if (keyOf && seen.has(key)) continue;
      seen.add(key);
      rows.push(row);
    }
    skip += page.rows.length;
    // The last page: an empty one, a short one, or the one that reaches the total.
    if (page.rows.length < pageSize || skip >= page.total) break;
  }
  return { rows, total: rows.length };
}

/** Rows asked for per request when a whole list is loaded. */
export const WHOLE_LIST_PAGE_SIZE = 100;

/**
 * The rows and the total in a list response. The API wraps its answer as
 * { data: { data: [...], total } }; some lists answer { data: [...], total } or a bare array.
 */
export function pagedListOf<T>(response: unknown): LoadedPage<T> {
  const outer = response as { data?: unknown; total?: unknown } | T[] | null | undefined;
  if (Array.isArray(outer)) return { rows: outer, total: outer.length };
  const inner = outer?.data as { data?: unknown; total?: unknown } | T[] | undefined;
  if (Array.isArray(inner)) return { rows: inner, total: Number(outer?.total ?? inner.length) };
  const rows = Array.isArray(inner?.data) ? (inner.data as T[]) : [];
  return { rows, total: Number(inner?.total ?? rows.length) };
}

/** A whole list in the shape one page of it has, so a screen reads it the same way. */
export interface WholeList<T> {
  data: T[];
  total: number;
  page: number;
  per_page: number;
}

type ListRequest = { url: string; method: 'get'; params: Record<string, unknown> };
type ListAnswer = { data?: unknown; error?: unknown };

/** Every row of a paged list, loaded page by page through an RTK Query base query. */
export async function wholeList<T extends { id: number }>(
  baseQuery: (request: ListRequest) => PromiseLike<ListAnswer> | ListAnswer,
  requestFor: (skip: number, limit: number) => ListRequest,
): Promise<{ data: WholeList<T> } | { error: unknown }> {
  let failure: unknown;
  try {
    const { rows, total } = await loadAllPages<T>(
      async (skip, limit) => {
        const result = await baseQuery(requestFor(skip, limit));
        if (result.error) {
          failure = result.error;
          throw new Error('page failed');
        }
        const page = pagedListOf<T>(result.data);
        return { rows: page.rows, total: page.total };
      },
      { pageSize: WHOLE_LIST_PAGE_SIZE, keyOf: (row) => row.id },
    );
    return { data: { data: rows, total, page: 1, per_page: total } };
  } catch (error) {
    if (failure !== undefined) return { error: failure };
    throw error;
  }
}
