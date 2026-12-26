// The one place the upload size limit is set for the web app.
//
// Change MAX_UPLOAD_SIZE_MB here and every upload screen, help text and error
// message follows. The servers must allow it too:
//   - API:   MAX_UPLOAD_SIZE (bytes) in the backend environment
//   - nginx: client_max_body_size, which must fit MAX_UPLOAD_BATCH_MB plus overhead

/** Largest single file a user may upload, in MB. */
export const MAX_UPLOAD_SIZE_MB = 100;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

/**
 * Largest total for one upload. Several files chosen together travel in one
 * request, and the server refuses a request that is too big as a whole.
 */
export const MAX_UPLOAD_BATCH_MB = MAX_UPLOAD_SIZE_MB * 5;
export const MAX_UPLOAD_BATCH_BYTES = MAX_UPLOAD_BATCH_MB * 1024 * 1024;

interface SizedFile {
  name: string;
  size: number;
}

/** A size in MB with at most one decimal, e.g. "6.5 MB". */
export const formatFileSize = (bytes: number): string =>
  `${Number.parseFloat((bytes / (1024 * 1024)).toFixed(1))} MB`;

export const isFileTooLarge = (file: Pick<SizedFile, 'size'>, maxSizeMB: number = MAX_UPLOAD_SIZE_MB): boolean =>
  file.size > maxSizeMB * 1024 * 1024;

export const splitBySize = <T extends SizedFile>(
  files: T[],
  maxSizeMB: number = MAX_UPLOAD_SIZE_MB,
): { accepted: T[]; rejected: T[] } => ({
  accepted: files.filter((f) => !isFileTooLarge(f, maxSizeMB)),
  rejected: files.filter((f) => isFileTooLarge(f, maxSizeMB)),
});

export const fileTooLargeMessage = (file: SizedFile, maxSizeMB: number = MAX_UPLOAD_SIZE_MB): string =>
  `"${file.name}" is ${formatFileSize(file.size)}. The largest file you can upload is ${maxSizeMB} MB.`;

/** Null when the files fit in one upload; otherwise what to tell the user. */
export const batchTooLargeMessage = (files: Pick<SizedFile, 'size'>[]): string | null => {
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total <= MAX_UPLOAD_BATCH_BYTES) return null;
  return `These files add up to ${formatFileSize(total)}. You can upload up to ${MAX_UPLOAD_BATCH_MB} MB at a time, so upload them in smaller groups.`;
};

/** Shown when the server itself refuses an upload as too large (HTTP 413). */
export const UPLOAD_TOO_LARGE_FOR_SERVER_MESSAGE =
  `That upload is too large. The largest file you can upload is ${MAX_UPLOAD_SIZE_MB} MB, and up to ${MAX_UPLOAD_BATCH_MB} MB at a time.`;
