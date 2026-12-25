/**
 * Downloads a file from an API endpoint that needs the signed-in user's token
 * (a plain link can't send it): fetch with the bearer token, then save the blob.
 * Throws an Error carrying the API's message when the download fails.
 */
export async function downloadFile(url: string, fallbackFilename: string, accept = '*/*'): Promise<string> {
  const token = localStorage.getItem('token');
  const response = await fetch(url, {
    headers: { Accept: accept, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });

  if (!response.ok) {
    throw new Error(apiMessage(await response.text(), response.status));
  }

  const filename = filenameFromDisposition(response.headers.get('content-disposition')) ?? fallbackFilename;
  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoking straight away can cancel the download in Safari and Firefox.
  setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
  return filename;
}

/** `attachment; filename="audit-log-20261220-1405.csv"` -> `audit-log-20261220-1405.csv`. */
export function filenameFromDisposition(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = header.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1].trim()) || null;
  } catch {
    return match[1].trim() || null;
  }
}

/** The message inside an API error body, whatever shape it came in. */
export function apiMessage(body: string, status: number): string {
  const fallback =
    status === 403 ? 'You do not have access to this.' : status === 401 ? 'Please sign in again.' : 'The download failed.';
  try {
    const parsed = JSON.parse(body);
    const message = parsed?.detail?.message ?? parsed?.message ?? parsed?.detail;
    return typeof message === 'string' && message.trim() ? message : fallback;
  } catch {
    return fallback;
  }
}
