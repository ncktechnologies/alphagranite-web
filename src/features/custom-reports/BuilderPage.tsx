import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Download, Save } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Container } from '@/components/common/container';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Toolbar, ToolbarActions, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { CustomReportsGate, Notice, PageSkeleton } from './access';
import { useCreateCustomReportMutation, useGetCustomReportCatalogQuery, useGetCustomReportQuery, useUpdateCustomReportMutation } from './api';
import { CalculationBuilder } from './CalculationBuilder';
import { ChartOptions } from './ChartOptions';
import { ColumnPicker } from './ColumnPicker';
import { DatasetPicker } from './DatasetPicker';
import { newDefinition } from './definition';
import { FilterBuilder } from './FilterBuilder';
import { HelpButton } from './HelpButton';
import { CUSTOM_REPORTS_PATH } from './paths';
import { ReportResults } from './ReportResults';
import { SaveReportDialog, type ReportDetails } from './SaveReportDialog';
import { hasSomethingToShow, modeOf, startSummary, unfinished, usableDefinition, withoutUnknownColumns, type ReportMode } from './summary';
import { GroupBuilder, MeasureBuilder } from './SummaryBuilder';
import { SummaryChart } from './SummaryChart';
import type { Catalog, CatalogDataset, ReportDefinition, ReportTemplate, SavedReport } from './types';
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

function startingPoint(catalog: Catalog, from?: { definition: ReportDefinition }) {
  const dataset = catalog.datasets.find((item) => item.key === from?.definition.dataset);
  if (!from || !dataset) return { definition: newDefinition(catalog.datasets[0]), removed: false };
  return withoutUnknownColumns(from.definition, dataset);
}

const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <Card>
    <CardHeader className="py-3.5"><CardTitle>{title}</CardTitle></CardHeader>
    <CardContent className="pt-0">{children}</CardContent>
  </Card>
);

interface BuilderProps {
  catalog: Catalog;
  /** The report being edited, or the one a copy starts from. */
  source?: SavedReport;
  copy: boolean;
  /** The current report it starts from. */
  template?: ReportTemplate;
}

function Builder({ catalog, source, copy, template }: BuilderProps) {
  const navigate = useNavigate();
  const [start] = useState(() => startingPoint(catalog, source ?? template));
  const [definition, setDefinition] = useState<ReportDefinition>(start.definition);
  const [mode, setMode] = useState<ReportMode>(() => modeOf(start.definition));
  // What the other kind of report looked like, to go back to it.
  const [parked, setParked] = useState<ReportDefinition | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [create, { isLoading: creating }] = useCreateCustomReportMutation();
  const [update, { isLoading: updating }] = useUpdateCustomReportMutation();
  const { exportReport, exporting } = useReportExport();

  const dataset = catalog.datasets.find((item) => item.key === definition.dataset)!;
  const period = dataset.columns.find((column) => column.key === dataset.period_column);
  const editing = source && !copy ? source : undefined;
  const usable = useMemo(() => usableDefinition(definition, dataset, mode), [definition, dataset, mode]);
  const preview = useDelayed(usable, PREVIEW_DELAY);
  const changed = definition !== start.definition || start.removed;

  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);

  const changeData = (next: CatalogDataset) => {
    setDefinition(newDefinition(next));
    setMode('list');
    setParked(null);
  };

  const changeMode = (next: ReportMode) => {
    if (next === mode) return;
    const { filters } = definition; // the filters belong to both
    const fresh = next === 'summary' ? startSummary(definition, dataset) : { ...newDefinition(dataset), filters };
    setParked(definition);
    setDefinition(parked ? { ...parked, filters } : fresh);
    setMode(next);
  };

  const details: ReportDetails = {
    name: source ? (copy ? `Copy of ${source.name}`.slice(0, 120) : source.name) : (template?.name ?? ''),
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
    const missing = unfinished(definition, dataset, mode);
    if (missing) {
      toast.warning(missing);
      return;
    }
    setSaveOpen(true);
  };

  return (
    <Container className="border-t pt-6">
      <Toolbar>
        <ToolbarHeading
          title={editing ? `Edit ${editing.name}` : 'New custom report'}
          description={template
            ? `Starts as "${template.report}". Change anything; the original report stays as it is.`
            : 'Choose the data, columns and filters. The table shows the result as you go.'}
        />
        <ToolbarActions>
          <HelpButton />
          <Button variant="outline" onClick={() => navigate(editing ? `${CUSTOM_REPORTS_PATH}/${editing.id}` : CUSTOM_REPORTS_PATH)}>
            Cancel
          </Button>
          <Button onClick={openSave} disabled={!hasSomethingToShow(usable)}><Save /> Save report</Button>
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
              <DatasetPicker datasets={catalog.datasets} value={dataset} onChange={changeData} />
              <p className="text-sm text-muted-foreground">{dataset.description}</p>
              <p className="text-xs text-muted-foreground">Changing the data starts the report again.</p>
              <Tabs value={mode} onValueChange={(value) => changeMode(value as ReportMode)} className="pt-2">
                <TabsList className="grid w-full grid-cols-2" size="sm" aria-label="Kind of report">
                  <TabsTrigger value="list">List of rows</TabsTrigger>
                  <TabsTrigger value="summary">Summary</TabsTrigger>
                </TabsList>
              </Tabs>
              <p className="text-xs text-muted-foreground">
                {mode === 'list' ? 'One line for each record.' : 'One line for each group, with counts, totals and averages.'}
              </p>
            </CardContent>
          </Card>
          {mode === 'list' ? (
            <Panel title="Columns"><ColumnPicker dataset={dataset} definition={definition} onChange={setDefinition} /></Panel>
          ) : (
            <>
              <Panel title="Group by"><GroupBuilder dataset={dataset} definition={definition} onChange={setDefinition} /></Panel>
              <Panel title="Figures"><MeasureBuilder dataset={dataset} definition={definition} operators={catalog.operators} onChange={setDefinition} /></Panel>
            </>
          )}
          <Panel title="Filters">
            {period && <p className="mb-3 text-sm text-muted-foreground">This data is worked out for a period: keep a filter on {period.label} with a start date.</p>}
            <FilterBuilder dataset={dataset} operators={catalog.operators} definition={definition} onChange={setDefinition} />
          </Panel>
          <Panel title="Calculations"><CalculationBuilder dataset={dataset} definition={definition} mode={mode} onChange={setDefinition} /></Panel>
          <Panel title={mode === 'summary' ? 'Totals and chart' : 'Totals'}>
            <Label className="flex items-center gap-2 font-normal">
              <Switch size="sm" checked={definition.totals} onCheckedChange={(totals) => setDefinition({ ...definition, totals })} />
              Show a total row
            </Label>
            {mode === 'summary' && <div className="mt-4"><ChartOptions dataset={dataset} definition={definition} onChange={setDefinition} /></div>}
          </Panel>
        </div>

        {hasSomethingToShow(preview) ? (
          <div className="min-w-0 space-y-5">
            {preview.chart && <SummaryChart title="Chart" body={{ definition: preview }} definition={preview} />}
            <ReportResults
              title="Preview"
              body={{ definition: preview }}
              sort={usable.sort}
              onSortChange={(sort) => setDefinition((current) => ({ ...current, sort }))}
              actions={
                <Button variant="outline" disabled={exporting || !hasSomethingToShow(usable)} onClick={() => exportReport({ definition: usable }, details.name || 'custom-report')}>
                  <Download /> {exporting ? 'Exporting…' : 'Export CSV'}
                </Button>
              }
            />
          </div>
        ) : (
          <Card><Notice>{mode === 'list' ? 'Add a column to see the report.' : 'Add a figure to see the report.'}</Notice></Card>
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
  const templateKey = reportId || copyFrom ? null : search.get('template');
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
  const template = catalog.data.templates.find((item) => item.key === templateKey);
  if (templateKey && !template) return <Notice>This starting point was not found, or you don't have access to its report.</Notice>;
  return <Builder key={`${reportId}-${copyFrom}-${templateKey}`} template={template} catalog={catalog.data} source={wantsSource ? source.data : undefined} copy={Boolean(copyFrom)} />;
}

export const CustomReportBuilderPage = () => (
  <CustomReportsGate build><BuilderLoader /></CustomReportsGate>
);
