import { useEffect, useMemo, useState } from 'react';
import { Download, Save } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Container } from '@/components/common/container';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Toolbar, ToolbarActions, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { CustomReportsGate, Notice, PageSkeleton } from './access';
import { useCreateCustomReportMutation, useGetCustomReportCatalogQuery, useGetCustomReportQuery, useUpdateCustomReportMutation } from './api';
import { ColumnPicker } from './ColumnPicker';
import { hasUnfinishedFilters, newDefinition, usableDefinition, withoutUnknownColumns } from './definition';
import { FilterBuilder } from './FilterBuilder';
import { CUSTOM_REPORTS_PATH } from './paths';
import { ReportResults } from './ReportResults';
import { SaveReportDialog, type ReportDetails } from './SaveReportDialog';
import type { Catalog, ReportDefinition, SavedReport } from './types';
import { useReportExport } from './use-export';

const PREVIEW_DELAY = 400;

function useDelayed<T>(value: T, delay: number): T {
  const [delayed, setDelayed] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return delayed;
}

function startingPoint(catalog: Catalog, source?: SavedReport) {
  const dataset = catalog.datasets.find((item) => item.key === source?.definition.dataset);
  if (!source || !dataset) return { definition: newDefinition(catalog.datasets[0]), removed: false };
  return withoutUnknownColumns(source.definition, dataset);
}

interface BuilderProps {
  catalog: Catalog;
  /** The report being edited, or the one a copy starts from. */
  source?: SavedReport;
  copy: boolean;
}

function Builder({ catalog, source, copy }: BuilderProps) {
  const navigate = useNavigate();
  const [start] = useState(() => startingPoint(catalog, source));
  const [definition, setDefinition] = useState<ReportDefinition>(start.definition);
  const [saveOpen, setSaveOpen] = useState(false);
  const [create, { isLoading: creating }] = useCreateCustomReportMutation();
  const [update, { isLoading: updating }] = useUpdateCustomReportMutation();
  const { exportReport, exporting } = useReportExport();

  const dataset = catalog.datasets.find((item) => item.key === definition.dataset)!;
  const editing = source && !copy ? source : undefined;
  const usable = useMemo(() => usableDefinition(definition, dataset), [definition, dataset]);
  const preview = useDelayed(usable, PREVIEW_DELAY);
  const changed = definition !== start.definition || start.removed;

  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);

  const details: ReportDetails = {
    name: source ? (copy ? `Copy of ${source.name}`.slice(0, 120) : source.name) : '',
    description: source?.description ?? null,
    shared_role_ids: editing?.shared_role_ids ?? [], // a copy starts private
  };

  const save = async (saved: ReportDetails) => {
    const body = { ...saved, definition: usable };
    try {
      const report = editing ? await update({ id: editing.id, body }).unwrap() : await create(body).unwrap();
      toast.success('Report saved');
      navigate(`${CUSTOM_REPORTS_PATH}/${report.id}`, { replace: true });
    } catch {
      // The base query has shown why; the dialog stays open.
    }
  };

  const openSave = () => {
    if (hasUnfinishedFilters(definition, dataset)) {
      toast.warning('Finish or remove the filters that are not filled in yet.');
      return;
    }
    setSaveOpen(true);
  };

  return (
    <Container className="border-t pt-6">
      <Toolbar>
        <ToolbarHeading
          title={editing ? `Edit ${editing.name}` : 'New custom report'}
          description="Choose the data, columns and filters. The table shows the result as you go."
        />
        <ToolbarActions>
          <Button variant="outline" onClick={() => navigate(editing ? `${CUSTOM_REPORTS_PATH}/${editing.id}` : CUSTOM_REPORTS_PATH)}>
            Cancel
          </Button>
          <Button onClick={openSave} disabled={!definition.columns.length}><Save /> Save report</Button>
        </ToolbarActions>
      </Toolbar>

      {start.removed && (
        <p className="mb-4 rounded-lg border bg-muted px-4 py-3 text-sm">
          This report has columns or filters you don't have access to. They were taken out here.
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader className="py-3.5"><CardTitle>Data</CardTitle></CardHeader>
            <CardContent className="space-y-2 pt-0">
              <Select
                value={dataset.key}
                onValueChange={(key) => setDefinition(newDefinition(catalog.datasets.find((item) => item.key === key)!))}
              >
                <SelectTrigger aria-label="Data"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {catalog.datasets.map((item) => <SelectItem key={item.key} value={item.key}>{item.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-sm text-muted-foreground">{dataset.description}</p>
              <p className="text-xs text-muted-foreground">Changing the data starts the columns and filters again.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="py-3.5"><CardTitle>Columns</CardTitle></CardHeader>
            <CardContent className="pt-0">
              <ColumnPicker dataset={dataset} definition={definition} onChange={setDefinition} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="py-3.5"><CardTitle>Filters</CardTitle></CardHeader>
            <CardContent className="pt-0">
              <FilterBuilder dataset={dataset} operators={catalog.operators} definition={definition} onChange={setDefinition} />
            </CardContent>
          </Card>
        </div>

        {preview.columns.length ? (
          <ReportResults
            title="Preview"
            body={{ definition: preview }}
            sort={definition.sort}
            onSortChange={(sort) => setDefinition((current) => ({ ...current, sort }))}
            actions={
              <Button variant="outline" disabled={exporting || !usable.columns.length} onClick={() => exportReport({ definition: usable }, editing?.name ?? 'custom-report')}>
                <Download /> {exporting ? 'Exporting…' : 'Export CSV'}
              </Button>
            }
          />
        ) : (
          <Card><Notice>Add a column to see the report.</Notice></Card>
        )}
      </div>

      {saveOpen && (
        <SaveReportDialog initial={details} roles={catalog.roles} saving={creating || updating} onSave={save} onClose={() => setSaveOpen(false)} />
      )}
    </Container>
  );
}

function BuilderLoader() {
  const { reportId } = useParams();
  const [search] = useSearchParams();
  const copyFrom = reportId ? null : search.get('from');
  const sourceId = Number(reportId ?? copyFrom);
  const wantsSource = Boolean(reportId ?? copyFrom);
  const catalog = useGetCustomReportCatalogQuery();
  const source = useGetCustomReportQuery(sourceId, { skip: !wantsSource, refetchOnMountOrArgChange: true });

  if (catalog.isLoading || (wantsSource && (source.isLoading || source.isUninitialized))) return <PageSkeleton />;
  if (!catalog.data?.datasets.length) return <Notice>The report builder could not be loaded. Try again.</Notice>;
  if (wantsSource && !source.data) return <Notice>This report was not found.</Notice>;
  if (reportId && !source.data?.can_edit) {
    return <Notice>Only the person who made this report can change it. Open it and save a copy instead.</Notice>;
  }
  return <Builder key={`${reportId}-${copyFrom}`} catalog={catalog.data} source={wantsSource ? source.data : undefined} copy={Boolean(copyFrom)} />;
}

export const CustomReportBuilderPage = () => (
  <CustomReportsGate build><BuilderLoader /></CustomReportsGate>
);
