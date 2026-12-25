import { toast } from 'sonner';
import { toServerPayload } from '@/lib/app-timezone';
import {
  exportAllParams,
  exportErrorMessage,
  exportUrl,
  filenameFromDisposition,
  rowCountLabel,
  skippedColumnsNote,
  type ExportColumn,
} from '@/lib/table-export';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const API_BASE = `${env?.VITE_ALPHA_GRANITE_BASE_URL || ''}/api/v1`;

export interface AllPagesExport {
  /** The list endpoint under /api/v1, e.g. "/fabs". */
  path: string;
  /** The params the list on screen was loaded with (filters, search, sort). */
  params?: Record<string, unknown>;
  /** Anything the export needs on top, e.g. which table is exporting. */
  extra?: Record<string, unknown>;
}

const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoking synchronously can cancel the download in Safari/Firefox.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const errorDetail = async (response: Response): Promise<unknown> => {
  try {
    const body = await response.json();
    return body?.detail ?? body?.message;
  } catch {
    return undefined;
  }
};

/**
 * "All pages": ask the list endpoint for a CSV of every row matching the current
 * filters and sort, with the columns the table shows, and save it. A toast shows
 * progress, the row count when done, and any column the server could not include.
 */
export async function downloadAllPagesCsv(
  request: AllPagesExport,
  columns: ExportColumn[],
  filename: string,
): Promise<boolean> {
  if (columns.length === 0) {
    toast.warning('There are no columns to export.');
    return false;
  }
  const params = toServerPayload(exportAllParams(request.params, columns, request.extra));
  const toastId = toast.loading('Preparing the export of all pages…');
  try {
    const token = localStorage.getItem('token') ?? '';
    const response = await fetch(exportUrl(API_BASE, request.path, params), {
      headers: { Accept: 'text/csv', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!response.ok) {
      toast.error(exportErrorMessage(response.status, await errorDetail(response)), { id: toastId });
      return false;
    }
    const rows = rowCountLabel(response.headers.get('X-Export-Row-Count'));
    if (rows) toast.loading(`Exporting ${rows}…`, { id: toastId });
    const blob = await response.blob();
    saveBlob(blob, filenameFromDisposition(response.headers.get('Content-Disposition'), filename));
    toast.success(rows ? `Exported ${rows}.` : 'Export complete.', { id: toastId });
    const leftOut = skippedColumnsNote(response.headers.get('X-Export-Skipped-Columns'), columns);
    if (leftOut) toast.warning(`These columns are not in the file: ${leftOut}.`, { duration: 10000 });
    return true;
  } catch {
    toast.error('The export could not be downloaded. Check your connection and try again.', { id: toastId });
    return false;
  }
}
