import { describe, expect, it } from 'vitest';
import {
  MAX_UPLOAD_BATCH_BYTES,
  MAX_UPLOAD_BATCH_MB,
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
  UPLOAD_TOO_LARGE_FOR_SERVER_MESSAGE,
  batchTooLargeMessage,
  fileTooLargeMessage,
  formatFileSize,
  isFileTooLarge,
  splitBySize,
} from './upload-limits';

const MB = 1024 * 1024;
const file = (name: string, size: number) => ({ name, size });

describe('upload limit', () => {
  it('is 100 MB per file, from one constant', () => {
    expect(MAX_UPLOAD_SIZE_MB).toBe(100);
    expect(MAX_UPLOAD_SIZE_BYTES).toBe(100 * MB);
    expect(MAX_UPLOAD_BATCH_BYTES).toBe(MAX_UPLOAD_BATCH_MB * MB);
    // One upload can carry several files, so the batch limit is a multiple of the file limit.
    expect(MAX_UPLOAD_BATCH_MB % MAX_UPLOAD_SIZE_MB).toBe(0);
    expect(MAX_UPLOAD_BATCH_MB).toBeGreaterThan(MAX_UPLOAD_SIZE_MB);
  });
});

describe('isFileTooLarge', () => {
  it('allows a file of exactly the limit and refuses one byte more', () => {
    expect(isFileTooLarge(file('a.mp4', 100 * MB))).toBe(false);
    expect(isFileTooLarge(file('a.mp4', 100 * MB + 1))).toBe(true);
  });

  it('allows the old 50 MB+ files that used to be refused', () => {
    expect(isFileTooLarge(file('slab.mov', 75 * MB))).toBe(false);
  });

  it('takes a different limit when a screen sets its own', () => {
    expect(isFileTooLarge(file('a.pdf', 6 * MB), 5)).toBe(true);
    expect(isFileTooLarge(file('a.pdf', 4 * MB), 5)).toBe(false);
  });
});

describe('splitBySize', () => {
  it('keeps the files that fit and sets aside the ones that do not', () => {
    const small = file('small.jpg', 2 * MB);
    const big = file('big.mov', 150 * MB);
    expect(splitBySize([small, big])).toEqual({ accepted: [small], rejected: [big] });
  });
});

describe('messages state the limit', () => {
  it('names the file, its size and the limit', () => {
    expect(fileTooLargeMessage(file('install video.mov', 150 * MB))).toBe(
      '"install video.mov" is 150 MB. The largest file you can upload is 100 MB.',
    );
    expect(fileTooLargeMessage(file('a.pdf', 6.5 * MB), 5)).toBe(
      '"a.pdf" is 6.5 MB. The largest file you can upload is 5 MB.',
    );
  });

  it('says nothing about a batch that fits', () => {
    expect(batchTooLargeMessage([file('a.mov', 100 * MB), file('b.mov', 100 * MB)])).toBeNull();
    expect(batchTooLargeMessage([])).toBeNull();
  });

  it('asks for fewer files when a batch is too big to send at once', () => {
    const files = Array.from({ length: 6 }, (_, i) => file(`clip-${i}.mov`, 90 * MB));
    expect(batchTooLargeMessage(files)).toBe(
      `These files add up to 540 MB. You can upload up to ${MAX_UPLOAD_BATCH_MB} MB at a time, so upload them in smaller groups.`,
    );
  });

  it('has a plain message for a server that refuses the upload', () => {
    expect(UPLOAD_TOO_LARGE_FOR_SERVER_MESSAGE).toContain('100 MB');
  });
});

describe('formatFileSize', () => {
  it('rounds to a readable size', () => {
    expect(formatFileSize(0)).toBe('0 MB');
    expect(formatFileSize(512 * 1024)).toBe('0.5 MB');
    expect(formatFileSize(100 * MB)).toBe('100 MB');
    expect(formatFileSize(1536 * MB)).toBe('1536 MB');
  });
});
