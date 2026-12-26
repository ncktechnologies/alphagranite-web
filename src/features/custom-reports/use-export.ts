import { toast } from 'sonner';
import { useExportCustomReportMutation } from './api';
import { csvFileName } from './definition';
import type { RunBody } from './types';

/** Downloads every row of a report as CSV. Errors are shown by the base query. */
export function useReportExport() {
  const [run, { isLoading, reset }] = useExportCustomReportMutation();

  const exportReport = async (body: RunBody, name: string) => {
    try {
      const csv = await run(body).unwrap();
      // Reading the response as text drops the mark Excel needs to read accents.
      const blob = new Blob(['\uFEFF', String(csv).replace(/^\uFEFF/, '')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = csvFileName(name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Revoking synchronously can cancel the download in Safari/Firefox.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('Report exported');
    } catch {
      // Already shown.
    } finally {
      reset(); // don't keep the whole file in the store
    }
  };

  return { exportReport, exporting: isLoading };
}
