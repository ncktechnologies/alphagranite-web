import { useState } from 'react';
import { Copy, Download, Pencil } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Container } from '@/components/common/container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { usePageTitle } from '@/hooks/use-page-title';
import { Toolbar, ToolbarActions, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { CustomReportsGate, Notice, PageSkeleton } from './access';
import { useGetCustomReportCatalogQuery, useGetCustomReportQuery } from './api';
import { DeleteReportButton } from './DeleteReportButton';
import { describeFilter, errorText } from './definition';
import { CUSTOM_REPORTS_PATH } from './paths';
import { ReportResults } from './ReportResults';
import { SummaryChart } from './SummaryChart';
import type { ReportSort, SavedReport } from './types';
import { useReportExport } from './use-export';

function OpenReport({ report }: { report: SavedReport }) {
  const navigate = useNavigate();
  const { data: catalog } = useGetCustomReportCatalogQuery();
  const { exportReport, exporting } = useReportExport();
  // undefined: the order the report was saved with.
  const [sort, setSort] = useState<ReportSort | null | undefined>(undefined);
  usePageTitle({ record: report.name });

  const { definition } = report;
  const shownSort = sort === undefined ? definition.sort : sort;
  const body = { report_id: report.id, ...(sort ? { sort } : {}) };
  const columns = catalog?.datasets.find((item) => item.key === definition.dataset)?.columns ?? [];
  const filters = definition.filters.flatMap((filter) => {
    const column = columns.find((item) => item.key === filter.column);
    return column ? [describeFilter(filter, column, report.value_labels[column.key])] : [];
  });

  return (
    <Container className="border-t pt-6">
      <Toolbar>
        <ToolbarHeading
          title={report.name}
          description={[report.description, report.is_mine ? null : `Made by ${report.owner_name ?? 'someone else'}`].filter(Boolean).join(' · ')}
        />
        <ToolbarActions>
          <Button variant="outline" onClick={() => navigate(CUSTOM_REPORTS_PATH)}>All custom reports</Button>
          {catalog?.can_build && (
            <Button variant="outline" onClick={() => navigate(`${CUSTOM_REPORTS_PATH}/new?from=${report.id}`)}><Copy /> Save a copy</Button>
          )}
          {report.can_edit && catalog?.can_build && (
            <>
              <Button variant="outline" onClick={() => navigate(`${CUSTOM_REPORTS_PATH}/${report.id}/edit`)}><Pencil /> Edit</Button>
              <DeleteReportButton report={report} onDeleted={() => navigate(CUSTOM_REPORTS_PATH, { replace: true })} />
            </>
          )}
        </ToolbarActions>
      </Toolbar>

      {!!filters.length && (
        <ul className="mb-4 flex flex-wrap gap-2" aria-label="Filters">
          {filters.map((text, index) => (
            <li key={index}><Badge variant="outline" className="h-auto whitespace-normal bg-card py-1 text-left">{text}</Badge></li>
          ))}
        </ul>
      )}

      {definition.chart && <div className="mb-5"><SummaryChart title={report.name} body={body} definition={definition} /></div>}

      <ReportResults
        title={report.dataset_label ?? 'Rows'}
        body={body}
        sort={shownSort}
        onSortChange={setSort}
        actions={
          <Button variant="outline" disabled={exporting} onClick={() => exportReport(body, report.name)}>
            <Download /> {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
        }
      />
    </Container>
  );
}

function ReportLoader() {
  const { reportId } = useParams();
  const { data: report, error, isLoading } = useGetCustomReportQuery(Number(reportId), { refetchOnMountOrArgChange: true });
  if (isLoading) return <PageSkeleton />;
  if (!report) return <Notice>{errorText(error, 'This report was not found.')}</Notice>;
  return <OpenReport key={report.id} report={report} />;
}

export const CustomReportPage = () => (
  <CustomReportsGate><ReportLoader /></CustomReportsGate>
);
