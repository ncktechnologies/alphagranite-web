import type { SortingState } from '@tanstack/react-table';

/**
 * Server-side sort and "All pages" export for tables that load one page at a time
 * (SOW M1 T1-T3). The list endpoint sorts and exports every row matching the filters;
 * these helpers turn the table's state into that request.
 */

export interface ServerSortParams {
  sort_by?: string;
  sort_dir?: 'asc' | 'desc';
}

/** Table column id -> the name the list endpoint sorts that column by. */
export type SortKeys = Readonly<Record<string, string>>;

/** The request's sort for the column the user sorted by; empty when it is not a server-sortable column. */
export function serverSortParams(sorting: SortingState | undefined, sortKeys: SortKeys): ServerSortParams {
  const first = sorting?.[0];
  if (!first || !isServerSortable(first.id, sortKeys)) return {};
  return { sort_by: sortKeys[first.id], sort_dir: first.desc ? 'desc' : 'asc' };
}

/** Whether the server can sort this column (others have their sort control turned off). */
export function isServerSortable(columnId: string | undefined, sortKeys: SortKeys): boolean {
  return !!columnId && Object.prototype.hasOwnProperty.call(sortKeys, columnId);
}

export interface ExportColumn {
  id: string;
  header: string;
}

/** Columns that are controls, not data (row actions, checkboxes, the arrow that opens a row): never part of an export. */
export const UI_ONLY_COLUMN_IDS: ReadonlySet<string> = new Set(['actions', 'select', 'reschedule', 'expander']);

// Paging belongs to the screen, not to an export of every row.
const PAGING_PARAMS = new Set(['skip', 'limit', 'page', 'page_size']);

/**
 * Query params for "All pages": the list's own filters and sort, plus the columns and
 * headings the table is showing. Empty values are dropped so the URL stays readable.
 */
export function exportAllParams(
  listParams: Record<string, unknown> | undefined,
  columns: ExportColumn[],
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const [key, value] of Object.entries({ ...(listParams ?? {}), ...extra })) {
    if (PAGING_PARAMS.has(key)) continue;
    if (value === undefined || value === null || value === '') continue;
    params[key] = value;
  }
  return {
    ...params,
    format: 'csv',
    scope: 'all',
    columns: columns.map((column) => column.id).join(','),
    headers: JSON.stringify(columns.map((column) => column.header)),
  };
}

const encodeParam = (key: string, value: unknown): string =>
  `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`;

/** The export URL: arrays repeat the key (a=1&a=2), as the rest of the app sends them. */
export function exportUrl(baseUrl: string, path: string, params: Record<string, unknown>): string {
  const query = Object.entries(params)
    .flatMap(([key, value]) =>
      Array.isArray(value) ? value.map((item) => encodeParam(key, item)) : [encodeParam(key, value)],
    )
    .join('&');
  const root = `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
  return query ? `${root}?${query}` : root;
}

/** The file name the server suggests, or the fallback. */
export function filenameFromDisposition(disposition: string | null | undefined, fallback: string): string {
  const match = disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  const name = match?.[1]?.trim();
  if (!name) return fallback.endsWith('.csv') ? fallback : `${fallback}.csv`;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** Headings of the columns the server left out of the file ("a, b"), or null when none were. */
export function skippedColumnsNote(skippedHeader: string | null | undefined, columns: ExportColumn[]): string | null {
  const ids = (skippedHeader ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.length === 0) return null;
  const headers = new Map(columns.map((column) => [column.id, column.header]));
  return ids.map((id) => headers.get(id) || id).join(', ');
}

/** "1,203 rows" / "1 row"; null when the server did not say. */
export function rowCountLabel(countHeader: string | null | undefined): string | null {
  const count = Number(countHeader);
  if (!countHeader || !Number.isFinite(count) || count < 0) return null;
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'row' : 'rows'}`;
}

/** The reason in an error response body ({"detail": ...} or {"message": ...}), if it has one. */
export function errorDetailFromBody(text: string): unknown {
  try {
    const body = JSON.parse(text) as { detail?: unknown; message?: unknown } | null;
    return body?.detail ?? body?.message ?? undefined;
  } catch {
    return undefined;
  }
}

/** A response header by name, whatever case it arrived in; null when it is not there. */
export function headerValue(headers: unknown, name: string): string | null {
  if (!headers || typeof headers !== 'object') return null;
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
    if (key.toLowerCase() !== wanted) continue;
    return value === undefined || value === null ? null : String(value);
  }
  return null;
}

/** What to tell the user when the export request fails. */
export function exportErrorMessage(status: number, detail: unknown): string {
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (status === 401) return 'Your session has expired. Sign in again, then export.';
  if (status === 403) return 'You do not have permission to export this list.';
  return 'The export could not be created. Please try again.';
}
