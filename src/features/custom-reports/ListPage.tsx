import { Copy, Pencil, Plus, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BackButton } from '@/components/common/BackButton';
import { Container } from '@/components/common/container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Toolbar, ToolbarActions, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { CustomReportsGate, Notice, PageSkeleton } from './access';
import { useGetCustomReportsQuery } from './api';
import { DeleteReportButton } from './DeleteReportButton';
import { HelpButton } from './HelpButton';
import { formatDay } from './definition';
import { CUSTOM_REPORTS_PATH } from './paths';
import type { SavedReport } from './types';
import { useCustomReportsAccess } from './use-access';

function ReportList({ title, reports, empty, canBuild }: { title: string; reports: SavedReport[]; empty: string; canBuild: boolean }) {
  const navigate = useNavigate();
  return (
    <Card>
      <CardHeader className="border-b py-3.5"><CardTitle>{title}</CardTitle></CardHeader>
      {reports.length ? (
        <ul className="divide-y">
          {reports.map((report) => (
            <li key={report.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1 basis-60">
                <Link to={`${CUSTOM_REPORTS_PATH}/${report.id}`} className="font-medium text-foreground hover:underline">{report.name}</Link>
                {report.description && <p className="text-sm text-muted-foreground">{report.description}</p>}
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {[
                    report.dataset_label,
                    report.is_mine ? null : `Made by ${report.owner_name ?? 'someone else'}`,
                    report.updated_at && `Updated ${formatDay(report.updated_at)}`,
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
              {report.is_mine && !!report.shared_role_ids.length && (
                <Badge variant="outline"><Users className="size-3" /> Shared</Badge>
              )}
              {canBuild && (
                <div className="flex items-center gap-2">
                  <Button variant="outline" mode="icon" title="Save a copy" aria-label={`Save a copy of ${report.name}`} onClick={() => navigate(`${CUSTOM_REPORTS_PATH}/new?from=${report.id}`)}><Copy /></Button>
                  {report.can_edit && (
                    <>
                      <Button variant="outline" mode="icon" title="Edit" aria-label={`Edit ${report.name}`} onClick={() => navigate(`${CUSTOM_REPORTS_PATH}/${report.id}/edit`)}><Pencil /></Button>
                      <DeleteReportButton report={report} />
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">{empty}</p>
      )}
    </Card>
  );
}

function Lists() {
  const navigate = useNavigate();
  const { canBuild } = useCustomReportsAccess();
  const { data: reports, isLoading } = useGetCustomReportsQuery(undefined, { refetchOnMountOrArgChange: true });
  if (isLoading) return <PageSkeleton />;
  if (!reports) return <Notice>The reports could not be loaded. Try again.</Notice>;

  return (
    <Container className="border-t pt-6">
      <Toolbar>
        <ToolbarHeading title="Custom Reports" description="Start from one of the current reports or from nothing, change what you need, save it and share it." />
        <ToolbarActions>
          <BackButton fallbackUrl="/report" />
          <HelpButton />
          {canBuild && <Button onClick={() => navigate(`${CUSTOM_REPORTS_PATH}/start`)}><Plus /> New report</Button>}
        </ToolbarActions>
      </Toolbar>
      <div className="space-y-5">
        {canBuild && (
          <ReportList title="My reports" canBuild reports={reports.filter((report) => report.is_mine)} empty="You have no saved reports yet. Choose New report to build one, or Help to see how it works." />
        )}
        <ReportList title="Shared with me" canBuild={canBuild} reports={reports.filter((report) => !report.is_mine)} empty="No reports are shared with you yet." />
      </div>
    </Container>
  );
}

export const CustomReportsPage = () => (
  <CustomReportsGate><Lists /></CustomReportsGate>
);
