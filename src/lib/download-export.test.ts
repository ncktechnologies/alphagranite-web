import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getFile = vi.fn();
const toast = { loading: vi.fn(() => 'toast-1'), success: vi.fn(), error: vi.fn(), warning: vi.fn() };

vi.mock('@/services/axiosBaseQuery', () => ({ getFile: (url: string) => getFile(url) }));
vi.mock('sonner', () => ({ toast }));

const COLUMNS = [
  { id: 'fab_id', header: 'FAB ID' },
  { id: 'notes', header: 'Notes' },
];
const REQUEST = { path: '/fabs', params: { skip: 50, limit: 25, current_stage: 'drafting' }, extra: { list: 'drafting' } };

describe('downloadAllPagesCsv', () => {
  let saved: { href: string; download: string | null }[];

  beforeEach(() => {
    saved = [];
    vi.clearAllMocks();
    vi.stubGlobal('document', {
      createElement: () => {
        const link = { href: '', download: null as string | null, setAttribute: (_: string, value: string) => { link.download = value; }, click: () => { saved.push(link); } };
        return link;
      },
      body: { appendChild: () => undefined, removeChild: () => undefined },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('asks the list endpoint for every row through the app client and saves the file', async () => {
    const { downloadAllPagesCsv } = await import('./download-export');
    getFile.mockResolvedValue({
      data: new Blob(['FAB ID\n1\n']),
      headers: { 'content-disposition': 'attachment; filename="drafting.csv"', 'x-export-row-count': '1203' },
    });

    expect(await downloadAllPagesCsv(REQUEST, COLUMNS, 'FabId')).toBe(true);

    const url = getFile.mock.calls[0][0] as string;
    expect(url).toContain('/api/v1/fabs?');
    expect(url).toContain('current_stage=drafting');
    expect(url).toContain('list=drafting');
    expect(url).toContain('format=csv&scope=all&columns=fab_id%2Cnotes');
    expect(url).not.toMatch(/skip=|limit=/);
    expect(saved.map((link) => link.download)).toEqual(['drafting.csv']);
    expect(toast.success).toHaveBeenCalledWith('Exported 1,203 rows.', { id: 'toast-1' });
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('asks at the server root for a list that is not under /api/v1', async () => {
    const { downloadAllPagesCsv } = await import('./download-export');
    getFile.mockResolvedValue({ data: new Blob(['x']), headers: {} });

    await downloadAllPagesCsv({ path: '/employees', atServerRoot: true }, COLUMNS, 'employees');
    expect(getFile.mock.calls[0][0]).toMatch(/\/employees\?format=csv/);
    expect(getFile.mock.calls[0][0]).not.toContain('/api/v1');
  });

  it('names the columns the server left out', async () => {
    const { downloadAllPagesCsv } = await import('./download-export');
    getFile.mockResolvedValue({ data: new Blob(['x']), headers: { 'x-export-skipped-columns': 'notes' } });

    expect(await downloadAllPagesCsv(REQUEST, COLUMNS, 'FabId')).toBe(true);
    expect(saved.map((link) => link.download)).toEqual(['FabId.csv']);
    expect(toast.warning).toHaveBeenCalledWith('These columns are not in the file: Notes.', { duration: 10000 });
  });

  it('shows the reason the server gave when it refuses the export', async () => {
    const { downloadAllPagesCsv } = await import('./download-export');
    getFile.mockRejectedValue({
      response: { status: 400, data: new Blob(['{"detail":"This export has 60,000 rows, which is more than the 50,000 row limit."}']) },
    });

    expect(await downloadAllPagesCsv(REQUEST, COLUMNS, 'FabId')).toBe(false);
    expect(saved).toEqual([]);
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('50,000 row limit'), { id: 'toast-1' });
  });

  it('says to check the connection when there was no answer', async () => {
    const { downloadAllPagesCsv } = await import('./download-export');
    getFile.mockRejectedValue(new Error('Network Error'));

    expect(await downloadAllPagesCsv(REQUEST, COLUMNS, 'FabId')).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Check your connection'), { id: 'toast-1' });
  });

  it('does not ask for a file with no columns', async () => {
    const { downloadAllPagesCsv } = await import('./download-export');
    expect(await downloadAllPagesCsv(REQUEST, [], 'FabId')).toBe(false);
    expect(getFile).not.toHaveBeenCalled();
  });
});
