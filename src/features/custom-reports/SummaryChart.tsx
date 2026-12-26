import { ReportChart } from '@/components/reports/ReportChart';
import { useRunCustomReportQuery } from './api';
import { chartData } from './chart-data';
import type { ReportDefinition, RunBody } from './types';

const NO_DATA = { categories: [], series: [] };

/** The chart of a summary. It has its own rows: the table shows one page at a time. */
export function SummaryChart({ title, body, definition }: { title: string; body: RunBody; definition: ReportDefinition }) {
  const { data, error, isLoading } = useRunCustomReportQuery({ body, page: 1, pageSize: 200 });
  if (error || !definition.chart) return null; // the table says what is wrong
  const chart = data && chartData(definition, data.columns, data.rows);
  if (data && !chart) return null;
  return (
    <div data-testid="report-chart">
      <ReportChart title={title} type={definition.chart.type} data={chart ?? NO_DATA} description={chart?.note || undefined} valueSuffix={chart?.suffix} height={300} isLoading={isLoading} />
    </div>
  );
}
