// eslint-disable-next-line @typescript-eslint/no-explicit-any
const baseUrl = `${(import.meta as any).env?.VITE_ALPHA_GRANITE_BASE_URL || ''}`;

/** The URL of a report export: the report's path with `format=csv` and the current filters. */
export function csvExportUrl(path: string, params: Record<string, string | number | boolean>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key !== 'limit' && key !== 'format') query.set(key, String(value));
  }
  query.set('format', 'csv');
  return `${path}?${query.toString()}`;
}

/**
 * Downloads a CSV that the API builds from every row matching the filters (not
 * only the rows loaded on the page). Same approach as lib/download-pdf.ts.
 * Throws an Error carrying the backend's message when the export fails.
 */
export async function downloadReportCsv(
  path: string,
  params: Record<string, string | number | boolean>,
  filename: string,
): Promise<void> {
  const token = localStorage.getItem('token');
  const response = await fetch(`${baseUrl}${csvExportUrl(path, params)}`, {
    headers: { Accept: 'text/csv', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const contentType = response.headers.get('content-type') || '';
  if (!response.ok || contentType.includes('application/json')) {
    const text = await response.text();
    let message: unknown = 'The export failed';
    try {
      const body = JSON.parse(text);
      message = body.message || body.detail?.message || body.detail || message;
    } catch {
      message = text || message;
    }
    throw new Error(typeof message === 'string' ? message : 'The export failed');
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoking synchronously can cancel the download in Safari/Firefox.
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
