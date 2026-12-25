import { Container } from '@/components/common/container';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import GraySidebar from '@/pages/jobs/components/job-details.tsx/GraySidebar';
import { Link, useLocation, useParams } from 'react-router';
import { useGetFabByIdQuery } from '@/store/api/job';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle, ChevronDown, MessageSquare, Pencil } from 'lucide-react';
import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { InstallChecklistForm } from './reviewCheckList';
import { InstallDateConflictBanner } from './InstallDateConflictBanner';
import { BackButton } from '@/components/common/BackButton';
import { stageConfig } from '@/utils/note-utils';
import { Can } from '@/components/permission';
import { FabFilesGallery } from '../../install-completion/components/FabFiles';
import { Documents } from '@/pages/shop/components/files';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useState } from 'react';

// Helper function to get all fab notes (unfiltered)
const getAllFabNotes = (fabNotes: any[]) => fabNotes || [];

// Helper function to get FAB status display
const getFabStatusInfo = (statusId: number | undefined) => {
    if (statusId === 0) return { className: 'bg-red-100 text-red-800', text: 'ON HOLD' };
    if (statusId === 1) return { className: 'bg-green-100 text-green-800', text: 'ACTIVE' };
    return { className: 'bg-accent text-foreground', text: 'LOADING' };
};

export function InstallSchedulingDetailsPage() {
    const location = useLocation();

    const { id } = useParams<{ id: string }>();
    const { data: fab, isLoading, isError, error } = useGetFabByIdQuery(Number(id));
    const isCompletionRoute = location.pathname.includes('install-scheduled');
    const [fabNotesOpen, setFabNotesOpen] = useState(false);

    // 👇 Determine which permission menu to use based on the route
    const permissionMenu = isCompletionRoute ? 'Install Scheduled' : 'Install to Schedule';

    // Prepare clickable links
    const jobNameLink = fab?.job_details?.id ? `/job/details/${fab.job_details.id}` : '#';
    const jobNumberLink = fab?.job_details?.job_number
        ? `https://alphagraniteaustin.moraware.net/sys/search?search=${fab.job_details.job_number}`
        : '#';

    const jobInfo = fab ? [
        { label: 'FAB ID', value: <Link to={`/sales/${fab.id}`} className="text-primary hover:underline">{String(fab.id)}</Link> },
        { label: 'FAB Type', value: <span className="uppercase">{fab.fab_type}</span> },
        { label: 'Account', value: fab.account_name },
        { label: 'Job name', value: fab.job_details?.name },
        { label: 'Job #', value: <Link to={`/job/details/${fab.job_details?.id}`} className="text-primary hover:underline">{fab.job_details?.job_number}</Link> },
        { label: 'Area (s)', value: fab.input_area },
        { label: 'Stone type', value: fab.stone_type_name || 'N/A' },
        { label: 'Stone color', value: fab.stone_color_name || 'N/A' },
        { label: 'Stone thickness', value: fab.stone_thickness_value || 'N/A' },
        { label: 'Edge', value: fab.edge_name || 'N/A' },
        { label: 'Total square ft', value: String(fab.total_sqft) },
        { label: 'Sales person', value: fab.sales_person_name || 'N/A' },
        { label: 'Job Notes', value: String(fab.job_details?.description || 'None') },
    ] : [];

    const sidebarSections = [
        {
            title: 'Notes',
            type: 'notes',
            notes: Array.isArray(fab?.notes)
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
            notes: getAllFabNotes(fab?.fab_notes || []).map(note => {
                const stage = note.stage || 'general';
                const config = stageConfig[stage] || stageConfig.general;
                return {
                    id: note.id,
                    avatar: note.created_by_name?.charAt(0).toUpperCase() || 'U',
                    avatarUrl: note.created_by_profile_image_url,
                    content: note?.note || '',
                    author: note.created_by_name || 'Unknown',
                    timestamp: note.created_at ? new Date(note.created_at).toLocaleDateString() : 'Unknown date',
                    category: config.label,
                    categoryColor: config.color,
                };
            })
        },
    ];

    if (isLoading) {
        return (
            <Container className="border-t">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <Skeleton className="h-8 w-64" />
                        <Skeleton className="h-4 w-80 mt-2" />
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                    <div className="lg:col-span-2 mt-6">
                        <div className="flex justify-between items-center">
                            <div>
                                <Skeleton className="h-6 w-32" />
                                <Skeleton className="h-4 w-16 mt-1" />
                            </div>
                            <div>
                                <Skeleton className="h-8 w-24" />
                            </div>
                        </div>
                        <Card className="mt-6 pt-6">
                            <CardHeader>
                                <Skeleton className="h-8 w-48" />
                            </CardHeader>
                            <CardContent>
                                <Skeleton className="h-64 w-full" />
                            </CardContent>
                        </Card>
                    </div>
                    <Skeleton className="h-96 w-full" />
                </div>
            </Container>
        );
    }

    if (isError) {
        return (
            <Container className="border-t">
                <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription>
                        Failed to load install scheduling details. {error && 'Please try again later.'}
                    </AlertDescription>
                </Alert>
            </Container>
        );
    }

    if (!fab) {
        return (
            <Container className="border-t">
                <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Not Found</AlertTitle>
                    <AlertDescription>
                        Install scheduling record not found.
                    </AlertDescription>
                </Alert>
            </Container>
        );
    }

    const statusInfo = getFabStatusInfo(fab.status_id);

    return (
        <Container className="border-t">
            {/* Sticky toolbar */}
            <div className="sticky top-0 z-10 bg-background border-b shadow-sm -mx-4 px-4">
                <Toolbar className="py-2 sm:py-3">
                    <div className="flex items-center justify-between w-full gap-2 flex-wrap">
                        <ToolbarHeading
                            title={
                                <div className="text-base sm:text-lg lg:text-2xl font-bold leading-tight">
                                    <a href={jobNameLink} className="hover:underline"
                                        target="_blank"
                                        rel="noreferrer"
                                    >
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
                            description="Install Scheduling Details"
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

            {/* P2-01: standing message while the saved install date is before shop completion */}
            <InstallDateConflictBanner
                fabId={fab.id}
                shopEstCompletionDate={(fab as { shop_est_completion_date?: string | null }).shop_est_completion_date}
            />

            {/* Original grid layout – unchanged */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <div className="lg:col-span-2">
                    <Card className="mt-6">
                        <CardHeader>
                            <CardTitle>Job Information</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-2 md:grid-cols-3 space-y-10">
                                {jobInfo.map((item, index) => (
                                    <div key={index}>
                                        <p className="text-sm text-text-foreground font-normal uppercase tracking-wide">
                                            {item.label}
                                        </p>
                                        <p className="font-semibold text-text text-base leading-[28px]">{item.value}</p>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="mt-6">
                        <CardHeader>
                            <CardTitle className="text-foreground text-xl font-bold">
                                FAB Files
                            </CardTitle>
                         
                        </CardHeader>
                        <CardContent className="p-3 sm:p-4 lg:p-5 space-y-5">
                            <Documents
                                fab={fab}
                                // onFileClick={handleFileClick}
                                showDeleteButton={false}
                            />
                        </CardContent>
                    </Card>
                    <Card className="my-6">
                        <Collapsible open={fabNotesOpen} onOpenChange={setFabNotesOpen}>
                            <CollapsibleTrigger asChild>
                                <CardHeader className="cursor-pointer select-none hover:bg-muted/30 transition-colors rounded-t-lg">
                                    <div className="flex items-center justify-between">
                                        <CardTitle className="flex items-center gap-2">
                                            <MessageSquare className="h-4 w-4 text-muted-foreground" />
                                            FAB Notes
                                            {fab.fab_notes?.length > 0 && (
                                                <Badge variant="secondary" className="text-xs font-normal ml-1">
                                                    {fab.fab_notes.length}
                                                </Badge>
                                            )}
                                        </CardTitle>
                                        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${fabNotesOpen ? 'rotate-180' : ''}`} />
                                    </div>
                                </CardHeader>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                                <CardContent className="pt-0 pb-5">
                                    <Separator className="mb-4" />
                                    <div className="mt-4">
                                        <GraySidebar sections={sidebarSections as any} className="bg-transparent border-none pl-0" />
                                    </div>
                                </CardContent>
                            </CollapsibleContent>
                        </Collapsible>
                    </Card>
                </div>

                {/* RIGHT: Review checklist – permission based on current route */}
                <Can action="create" on={permissionMenu}>
                    <div className='border-l'>
                        <Card className='border-none py-6'>
                            <CardHeader className='border-b pb-4 flex-col items-start'>
                                <CardTitle className='font-semibold text-text'>FAB ID</CardTitle>
                                <p className="text-sm text-text-foreground">
                                    Review and approve install scheduling details
                                </p>
                            </CardHeader>
                            <CardContent>
                                <InstallChecklistForm fabId={fab.id} showCompletionFields={isCompletionRoute} />
                            </CardContent>
                        </Card>
                    </div>
                </Can>
            </div>
        </Container>
    );
}