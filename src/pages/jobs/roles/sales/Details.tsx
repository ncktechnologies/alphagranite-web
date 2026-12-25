import { useState } from 'react';
import { Container } from '@/components/common/container';
import { Card, CardHeader, CardTitle, CardContent, CardHeading } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useGetFabByIdQuery, useRestoreFabMutation } from '@/store/api/job';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle, Archive, ArchiveRestore, Pencil, Trash2 } from 'lucide-react';
import { FileGallery, type FileSource, type UnifiedFile } from '@/pages/jobs/components/FileGallery';
import { FileViewer } from '../drafters/components';
import { BackButton } from '@/components/common/BackButton';
import GraySidebar from '@/pages/jobs/components/job-details.tsx/GraySidebar';
import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { Can } from '@/components/permission';
import { stageConfig } from '@/utils/note-utils';
import { usePermission } from '@/hooks/use-permission';
import { apiErrorMessage, FabRemovalAction, isRemovedStatus } from '@/lib/fab-removal';
import { getStageDisplayName } from '@/hooks/use-job-stage';
import { RemoveFabDialog } from './components/RemoveFabDialog';
import { FabHoldBanner } from '@/components/common/FabHoldBanner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FabActivityTab } from './components/FabActivityTab';
import { FabInformationTab } from './components/FabInformationTab';

// ─── NEW IMPORTS ──────────────────────────────────────────────────────────
import { useGetWorkstationsQuery } from '@/store/api/workstation';
import { useGetEmployeesQuery } from '@/store/api/employee';
import { PlanStageCard } from '@/pages/shop/components/statusDetails';

// Helper function to get FAB status display
const getFabStatusInfo = (statusId: number | undefined, statusSlug?: string | null) => {
  if (statusSlug === 'archived') return { className: 'bg-muted text-muted-foreground', text: 'ARCHIVED' };
  if (statusSlug === 'deleted') return { className: 'bg-destructive/10 text-destructive', text: 'DELETED' };
  if (statusId === 0) return { className: 'bg-red-100 text-red-800', text: 'ON HOLD' };
  if (statusId === 1) return { className: 'bg-green-100 text-green-800', text: 'ACTIVE' };
  return { className: 'bg-accent text-foreground', text: 'LOADING' };
};

const FAB_DETAIL_TABS = ['overview', 'information', 'activity'];

export function SalesDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeFile, setActiveFile] = useState<UnifiedFile | null>(null);
  const [removalAction, setRemovalAction] = useState<FabRemovalAction | null>(null);
  // The open tab lives in the address (?tab=activity) so a link can point straight at it.
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab') ?? '';
  const activeTab = FAB_DETAIL_TABS.includes(requestedTab) ? requestedTab : 'overview';
  const openTab = (tab: string) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'overview') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };
  // Same rule as the API: Write (or Delete) on FAB IDs; super admins always.
  const canRemoveFab = usePermission('FAB IDs').canDelete;
  const [restoreFab, { isLoading: isRestoring }] = useRestoreFabMutation();

  // ─── Existing query ─────────────────────────────────────────────────────
  const { data: response, isLoading, isError, error } = useGetFabByIdQuery(Number(id));
  const fab = (response as any)?.data ?? response;

  // ─── NEW: fetch workstations & employees for plan cards ────────────────
  const { data: workstationsData } = useGetWorkstationsQuery();
  const workstations: any[] = workstationsData?.data || (Array.isArray(workstationsData) ? workstationsData : []);

  const { data: employeesData } = useGetEmployeesQuery();
  const employees: any[] = employeesData?.data || (Array.isArray(employeesData) ? employeesData : []);

  // ─── Prepare links ──────────────────────────────────────────────────────
  const jobNameLink = fab?.job_details?.id ? `/job/details/${fab.job_details.id}` : '#';
  const jobNumberLink = fab?.job_details?.job_number
    ? `https://alphagraniteaustin.moraware.net/sys/search?search=${fab.job_details.job_number}`
    : '#';

  // ─── File sources ───────────────────────────────────────────────────────
  const fileSources: FileSource[] = (() => {
    if (!fab) return [];
    const sources: FileSource[] = [];

    const toUnifiedFiles = (files: any[]): UnifiedFile[] =>
      (files ?? []).map((f): UnifiedFile => ({
        id: String(f.id),
        name: f.name || f.filename || `File_${f.id}`,
        size: parseInt(f.file_size) || f.size || 0,
        type: f.file_type || f.mime_type || 'application/octet-stream',
        url: f.file_url || f.url || '',
        stage_name: f.stage_name ?? f.stage,
        stage: f.stage_name ?? f.stage,
        file_design: f.file_design,
        uploaded_by_name: f.uploaded_by_name ?? f.uploader_name,
        uploadedBy: f.uploaded_by_name ?? f.uploader_name,
        uploadedAt: f.created_at ? new Date(f.created_at) : undefined,
        _raw: f,
      }));

    if (fab.draft_data?.files?.length) sources.push({ kind: 'raw', data: toUnifiedFiles(fab.draft_data.files) });
    if (fab.slabsmith_data?.files?.length) sources.push({ kind: 'raw', data: toUnifiedFiles(fab.slabsmith_data.files) });
    if (fab.sales_ct_data?.files?.length) sources.push({ kind: 'raw', data: toUnifiedFiles(fab.sales_ct_data.files) });
    if (fab.cnc_data?.files?.length) sources.push({ kind: 'raw', data: toUnifiedFiles(fab.cnc_data.files) });
    if (fab.files?.length) sources.push({ kind: 'raw', data: toUnifiedFiles(fab.files) });
    if (fab.operator_files?.length) sources.push({ kind: 'raw', data: toUnifiedFiles(fab.operator_files) });

    const shopRevisionFiles: any[] = [];
    (fab.shop_revisions || []).forEach((rev: any) => {
      if (rev.files?.length) shopRevisionFiles.push(...rev.files);
    });
    if (shopRevisionFiles.length) sources.push({ kind: 'raw', data: toUnifiedFiles(shopRevisionFiles) });

    return sources;
  })();
  const totalFileCount = fileSources.reduce((sum, s) => sum + (s.kind === 'raw' ? s.data.length : 0), 0);

  // ─── NEW: extract and sort plans ──────────────────────────────────────
  const plans: any[] = [...(fab?.plans || [])].sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));

  // ─── Sidebar sections ───────────────────────────────────────────────────
  const sidebarSections = fab
    ? [
        {
          title: 'Job Details',
          type: 'details',
          items: [
            { label: 'Account', value: fab.account_name || '—' },
            { label: 'Fab ID', value: fab.id },
            { label: 'Area', value: fab.input_area || '—' },
            {
              label: 'Material',
              value: fab.stone_type_name
                ? `${fab.stone_type_name} - ${fab.stone_color_name || ''} - ${fab.stone_thickness_value || ''}`
                : '—',
            },
            { label: 'Fab Type', value: <span className="uppercase">{fab.fab_type || '—'}</span> },
            { label: 'Edge', value: fab.edge_name || '—' },
            { label: 'Total S.F', value: fab.total_sqft?.toString() || '—' },
            { label: 'Sales Person', value: fab.sales_person_name || '—' },
            {
              label: 'Job Notes',
              value: fab.job_details?.description || 'None',
            },
          ],
        },
        {
          title: 'Notes',
          type: 'notes',
          notes: Array.isArray(fab.notes)
            ? fab.notes.map((note: string, index: number) => ({
                id: index,
                avatar: 'N',
                avatarUrl: note.created_by_profile_image_url,
                content: note,
                author: '',
                timestamp: '',
              }))
            : [],
        },
        {
          title: 'FAB Notes',
          type: 'notes',
          notes: Array.isArray(fab.fab_notes)
            ? fab.fab_notes.map((note: any) => {
                const stage = note?.stage || 'general';
                const config = stageConfig[stage] || stageConfig.general;
                return {
                  id: note?.id,
                  avatar: note?.created_by_name?.charAt(0).toUpperCase() || 'U',
                  content: note?.note || '',
                  author: note?.created_by_name || 'Unknown',
                  timestamp: note?.created_at ? new Date(note.created_at).toLocaleDateString() : 'Unknown date',
                  category: config.label,
                  categoryColor: config.color,
                  avatarUrl: note.created_by_profile_image_url,
                };
              })
            : [],
        },
      ]
    : [];

  const handleFileClick = (file: UnifiedFile) => setActiveFile(file);

  // ─── Loading skeleton ──────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="sticky top-0 z-10 bg-background border-b px-4 sm:px-6 lg:px-8 py-3">
          <Skeleton className="h-8 w-72 mb-1" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex flex-col lg:flex-row flex-1 min-h-0">
          <div className="w-full lg:w-[220px] xl:w-[260px] shrink-0 border-r">
            <Skeleton className="h-full min-h-[300px] w-full" />
          </div>
          <div className="flex-1 p-4 sm:p-6 space-y-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  // ─── Error state ────────────────────────────────────────────────────────
  if (isError || !fab) {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="sticky top-0 z-10 bg-background border-b px-4 sm:px-6 lg:px-8 py-3">
          <ToolbarHeading title="Error loading FAB" description="Could not load sales details" />
        </div>
        <div className="p-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>
              {error ? `Failed to load FAB data: ${JSON.stringify(error)}` : 'Failed to load FAB data'}
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  // ─── Full‑screen file viewer ──────────────────────────────────────────
  if (activeFile) {
    return (
      <div className="fixed inset-0 z-50 bg-background overflow-auto">
        <FileViewer file={activeFile} onClose={() => setActiveFile(null)} />
      </div>
    );
  }

  const statusInfo = getFabStatusInfo(fab.status_id, fab.status_slug);
  const isRemoved = isRemovedStatus(fab.status_slug);
  const removal = fab.removal;

  const handleRestore = async () => {
    try {
      const result = await restoreFab(fab.id).unwrap();
      toast.success(`FAB ${fab.id} restored to ${getStageDisplayName(result.current_stage)}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not restore the FAB.'));
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-muted">
      {/* Sticky toolbar */}
      <div className="sticky top-0 z-10 bg-background border-b shadow-sm">
        <div className="px-3 sm:px-4 lg:px-6">
          <Toolbar className="py-2 sm:py-3">
            <div className="flex items-center justify-between w-full gap-2 flex-wrap">
              <ToolbarHeading
                title={
                  <div className="text-base sm:text-lg lg:text-2xl font-bold leading-tight">
                    <a href={jobNameLink} className="hover:underline" target="_blank" rel="noreferrer">
                      {fab?.job_details?.name || `Job ${fab?.job_id}`}
                    </a>
                    <span className="mx-1 text-placeholder">·</span>
                    <a
                      href={jobNumberLink}
                      className="hover:underline text-secondary-foreground"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {fab?.job_details?.job_number || fab?.job_id}
                    </a>
                  </div>
                }
                description="Fab Details"
              />
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusInfo.className}`}>
                  {statusInfo.text}
                </span>
                <BackButton />
              </div>
            </div>
          </Toolbar>
        </div>
      </div>

      {isRemoved && (
        <div className="px-3 sm:px-4 lg:px-6 pt-3">
          <Alert variant={fab.status_slug === 'deleted' ? 'destructive' : 'info'}>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>
              {fab.status_slug === 'deleted' ? 'This FAB was deleted' : 'This FAB is archived'}
              {removal?.by_name ? ` by ${removal.by_name}` : ''}
              {removal?.at ? ` on ${new Date(removal.at).toLocaleDateString()}` : ''}
              {removal?.stage ? ` (was in ${getStageDisplayName(removal.stage)})` : ''}
            </AlertTitle>
            <AlertDescription>
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <span>Reason: {removal?.reason || '—'}. It is hidden from every widget, list and report.</span>
                {fab.status_slug === 'archived' && canRemoveFab && (
                  <Button size="sm" variant="outline" onClick={handleRestore} disabled={isRestoring}>
                    <ArchiveRestore className="h-4 w-4" />
                    {isRestoring ? 'Restoring…' : 'Restore FAB'}
                  </Button>
                )}
              </div>
            </AlertDescription>
          </Alert>
        </div>
      )}

      {!isRemoved && <FabHoldBanner holdInfo={fab.hold_info} className="mx-3 sm:mx-4 lg:mx-6 mt-3 w-auto" />}

      {/* Main two‑column layout */}
      <div className="flex flex-col lg:flex-row flex-1 min-h-0">
        {/* Sticky sidebar */}
        <aside
          className={[
            'w-full bg-background border-b',
            'lg:w-[220px] xl:w-[260px] lg:shrink-0',
            'lg:sticky lg:top-[50px]',
            'lg:self-start',
            'lg:max-h-[calc(100vh-50px)]',
            'lg:overflow-y-auto',
            'lg:border-b-0 lg:border-r',
          ].join(' ')}
        >
          <GraySidebar sections={sidebarSections as any} jobId={fab?.job_id} />
        </aside>

        {/* Main content */}
        <main className="flex-1 min-w-0 p-3 sm:p-4 lg:p-5">
         <Tabs value={activeTab} onValueChange={openTab}>
          <TabsList variant="line" className="mb-4 w-full overflow-x-auto">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="information">All FAB information</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
          {/* ─── FAB Files Card ─────────────────────────────────────────── */}
          <Card>
            <CardHeader>
              <CardHeading className="flex flex-col items-start py-4">
                <CardTitle className="text-foreground leading-[32px] text-2xl font-bold">
                  FAB Files
                  {totalFileCount > 0 && (
                    <span className="ml-2 text-base font-normal text-placeholder">
                      ({totalFileCount})
                    </span>
                  )}
                </CardTitle>
                <p className="text-sm text-secondary-foreground">
                  Drafting, SlabSmith, Sales CT, CNC, Operator, and Shop Revision files
                </p>
              </CardHeading>
              {!isRemoved && (
                <div className="flex flex-wrap items-center gap-2">
                  <Can on='View all FABS' action='create'>
                    <Button
                      onClick={() => navigate(`/sales/edit/${id}`)}
                      className="flex items-center gap-2"
                    >
                      <Pencil className="h-4 w-4" />
                      Edit FAB Details
                    </Button>
                  </Can>
                  {canRemoveFab && (
                    <>
                      <Button variant="outline" onClick={() => setRemovalAction('archive')} className="flex items-center gap-2">
                        <Archive className="h-4 w-4" />
                        Archive
                      </Button>
                      <Button variant="destructive" onClick={() => setRemovalAction('delete')} className="flex items-center gap-2">
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </Button>
                    </>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent>
              <FileGallery
                sources={fileSources}
                onFileClick={handleFileClick}
                defaultLayout="card"
                emptyMessage="No files have been uploaded for this FAB yet."
              />
            </CardContent>
          </Card>

          {/* ─── NEW: Plans by Stage Card (read‑only) ──────────────────── */}
          {plans.length > 0 && (
            <Card>
              <CardHeader className="border-b pb-4">
                <CardHeading>
                  <CardTitle>Plans by Stage</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    {plans.length} stage{plans.length !== 1 ? 's' : ''} 
                  </p>
                </CardHeading>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                  {plans.map((plan: any) => (
                    <PlanStageCard
                      key={plan.id}
                      plan={plan}
                      workstations={workstations}
                      employees={employees}
                      totalPlans={plans.length}
                      onSaved={() => {}} // no‑op in read‑only mode
                      disabled={true}           // forces read‑only
                      canEdit={false}           // disables any edit UI
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ─── Shop Revision History (read‑only) ─────────────────────── */}
          {(fab?.shop_revisions?.length ?? 0) > 0 && (
            <Card>
              <CardHeader className="border-b pb-4">
                <CardHeading>
                  <CardTitle>Shop Revision History</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    {fab.shop_revisions.length} revision{fab.shop_revisions.length !== 1 ? 's' : ''}
                  </p>
                </CardHeading>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                {fab.shop_revisions.map((revision: any) => (
                  <div
                    key={revision.id}
                    className={`rounded-md border p-3 ${revision.revision_completed ? 'border-border' : 'border-orange-300'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-sm">Revision #{revision.id}</p>
                      <span className={`text-xs ${revision.revision_completed ? 'text-green-700 dark:text-green-400' : 'text-orange-700 dark:text-orange-400'}`}>
                        {revision.revision_completed ? 'Completed' : 'Pending'}
                      </span>
                    </div>
                    {revision.shop_revision_type && (
                      <p className="text-sm text-muted-foreground mt-1">{revision.shop_revision_type}</p>
                    )}
                    <p className="text-sm text-secondary-foreground mt-1">{revision.revision_note || 'No note provided.'}</p>
                    {revision.revision_feedback && (
                      <p className="text-sm text-foreground mt-1">
                        <span className="font-medium">Feedback:</span> {revision.revision_feedback}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      Requested by {revision.requested_by_name || 'Unknown'}
                      {revision.created_at && ` on ${new Date(revision.created_at).toLocaleDateString()}`}
                      {revision.completed_at && ` · Completed ${new Date(revision.completed_at).toLocaleDateString()}`}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          </TabsContent>

          <TabsContent value="information">
            <FabInformationTab fab={fab} fileSources={fileSources} onFileClick={handleFileClick} />
          </TabsContent>

          <TabsContent value="activity">
            <FabActivityTab fabId={fab.id} />
          </TabsContent>
         </Tabs>
        </main>
      </div>

      {removalAction && (
        <RemoveFabDialog
          open={!!removalAction}
          action={removalAction}
          fabId={fab.id}
          currentStage={fab.current_stage}
          onClose={() => setRemovalAction(null)}
        />
      )}
    </div>
  );
}