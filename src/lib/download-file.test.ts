import { describe, expect, it } from 'vitest';
import { apiMessage, filenameFromDisposition } from './download-file';

describe('filenameFromDisposition', () => {
  it('reads the file name the API suggests', () => {
    expect(filenameFromDisposition('attachment; filename="audit-log-20261220-1405.csv"')).toBe(
      'audit-log-20261220-1405.csv',
    );
    expect(filenameFromDisposition('attachment; filename=report.csv')).toBe('report.csv');
    expect(filenameFromDisposition("attachment; filename*=UTF-8''audit%20log.csv")).toBe('audit log.csv');
  });

  it('is null when there is none', () => {
    expect(filenameFromDisposition(null)).toBeNull();
    expect(filenameFromDisposition('inline')).toBeNull();
  });
});

describe('apiMessage', () => {
  it('finds the message in the shapes the API uses', () => {
    expect(apiMessage('{"detail":{"message":"Permission denied: you cannot view the audit log"}}', 403)).toBe(
      'Permission denied: you cannot view the audit log',
    );
    expect(apiMessage('{"detail":"Not authenticated"}', 401)).toBe('Not authenticated');
    expect(apiMessage('{"message":"sort_by must be one of: created_at"}', 400)).toBe(
      'sort_by must be one of: created_at',
    );
  });

  it('falls back to a plain sentence', () => {
    expect(apiMessage('<html>Bad gateway</html>', 502)).toBe('The download failed.');
    expect(apiMessage('', 403)).toBe('You do not have access to this.');
    expect(apiMessage('{"detail":[{"msg":"x"}]}', 401)).toBe('Please sign in again.');
  });
});
