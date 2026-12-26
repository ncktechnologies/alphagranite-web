import { toast } from 'sonner';
import { toServerPayload } from '@/lib/app-timezone';
import { getFile } from '@/services/axiosBaseQuery';
import {
  errorDetailFromBody,
  exportAllParams,
  exportErrorMessage,
  exportUrl,
  filenameFromDisposition,
  headerValue,
  rowCountLabel,
  skippedColumnsNote,
  type ExportColumn,
} from '@/lib/table-export';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const SERVER = env?.VITE_ALPHA_GRANITE_BASE_URL || '';

export interface AllPagesExport {
  /** The list endpoint under /api/v1, e.g. "/fabs". */
  path: string;
  /** For the few endpoints that are not under /api/v1, e.g. "/employees". */
  atServerRoot?: boolean;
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

interface FailedDownload {
  response?: { status?: number; data?: unknown };
}

// The error body of a file request arrives as a Blob.
const errorDetail = async (data: unknown): Promise<unknown> => {
  if (typeof Blob !== 'undefined' && data instanceof Blob) return errorDetailFromBody(await data.text());
  if (typeof data === 'string') return errorDetailFromBody(data);
  return (data as { detail?: unknown; message?: unknown } | undefined)?.detail;
};

/**
 * "All pages": ask the list endpoint for a CSV of every row matching the current
 * filters and sort, with the columns the table shows, and save it. A toast shows
 * progress, the row count when done, and any column the server could not include.
 * The request goes through the app's HTTP client, so an expired session is renewed
 * and the download retried instead of failing.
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
    const response = await getFile(exportUrl(request.atServerRoot ? SERVER : `${SERVER}/api/v1`, request.path, params));
    const rows = rowCountLabel(headerValue(response.headers, 'X-Export-Row-Count'));
    saveBlob(response.data, filenameFromDisposition(headerValue(response.headers, 'Content-Disposition'), filename));
    toast.success(rows ? `Exported ${rows}.` : 'Export complete.', { id: toastId });
    const leftOut = skippedColumnsNote(headerValue(response.headers, 'X-Export-Skipped-Columns'), columns);
    if (leftOut) toast.warning(`These columns are not in the file: ${leftOut}.`, { duration: 10000 });
    return true;
  } catch (error) {
    const failed = (error as FailedDownload | undefined)?.response;
    if (failed?.status) {
      // The server answered: say why (too many rows, no permission, ...).
      toast.error(exportErrorMessage(failed.status, await errorDetail(failed.data)), { id: toastId });
    } else {
      toast.error('The export could not be downloaded. Check your connection and try again.', { id: toastId });
    }
    return false;
  }
}
