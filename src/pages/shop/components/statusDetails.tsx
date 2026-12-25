import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router';
import { format } from 'date-fns';
import { toast } from 'sonner';
import {
    AlertCircle, Pencil, X, LoaderCircle,
    CheckCircle2, Clock, CalendarDays, ChevronDown,
    MessageSquare, Save, Plus, Upload,
    Trash2,
    Info,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Select, SelectContent, SelectItem,
    SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
    Collapsible, CollapsibleContent, CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import {
    useGetFabByIdQuery,
    useUpdateFabMutation,
    useCreateFabNoteMutation,
    useDeleteFileMutation,
} from '@/store/api/job';
import {
    useCreateShopRevisionMutation,
    useGetShopRevisionsByFabIdQuery,
    useAddFilesToShopRevisionMutation,
} from '@/store/api/shopRevision';
import { useUpdateShopPlanMutation, useDeleteShopPlanMutation } from '@/store/api';
import { useGetWorkstationsQuery, useGetWorkStationByPlanningSectionsQuery } from '@/store/api/workstation';
import { useGetEmployeesQuery } from '@/store/api/employee';
import { BackButton } from '@/components/common/BackButton';
import { usePlanSections } from '@/hooks/usePlanningSection';
import { useSelector } from 'react-redux';
import { SCTTimer } from '@/pages/jobs/roles/back-to-sales/components/SCTTimer';
import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { FileGallery, type FileSource, type UnifiedFile } from '@/pages/jobs/components/FileGallery';
import { FileViewer } from '@/pages/jobs/roles/drafters/components';
import CreatePlanSheet from './createEvent';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { usePermission, useIsSuperAdmin } from '@/hooks/use-permission';
import { UniversalUploadModal } from '@/components/universal-upload';
import { Input } from '@/components/ui/input';
import Popup from '@/components/ui/popup';
import { addWorkingHours, createLocalDateTime } from '@/lib/shop-time';
import { SHOP_REVISION_TYPE_OPTIONS } from '@/lib/report-corrections';

// ─── Constants & Helpers ──────────────────────────────────────────────────

const WORKING_TIME_SLOTS = (() => {
    const slots: { value: string; label: string }[] = [];
    for (let h = 7; h <= 16; h++) {
        if (h === 12) continue; // skip break
        for (const m of [0, 15, 30, 45]) {
            if (h === 22 && m > 0) break;
            const hh = String(h).padStart(2, '0');
            const mm = String(m).padStart(2, '0');
            const value = `${hh}:${mm}`;
            const period = h < 12 ? 'AM' : 'PM';
            const displayH = h % 12 === 0 ? 12 : h % 12;
            slots.push({ value, label: `${displayH}:${mm} ${period}` });
        }
    }
    return slots;
})();

const noteStageConfig: Record<string, { label: string; color: string }> = {
    shop_status: { label: 'Shop Status', color: 'text-blue-700' },
    templating: { label: 'Templating', color: 'text-blue-700' },
    pre_draft_review: { label: 'Pre-Draft Review', color: 'text-indigo-700' },
    drafting: { label: 'Drafting', color: 'text-green-700' },
    cut_list: { label: 'Final Programming', color: 'text-purple-700' },
    cutting: { label: 'Cutting', color: 'text-orange-700' },
    install_scheduling: { label: 'Install Scheduling', color: 'text-teal-700' },
    install_completion: { label: 'Install Completion', color: 'text-cyan-700' },
    shop: { label: 'Shop', color: 'text-indigo-700' },
    general: { label: 'General', color: 'text-secondary-foreground' },
};

const parseDateString = (s: string | undefined): Date | undefined => {
    if (!s) return undefined;
    const parts = s.split('-');
    if (parts.length === 3) return new Date(+parts[0], +parts[1] - 1, +parts[2]);
    const d = new Date(s);
    return isNaN(d.getTime()) ? undefined : d;
};

const formatDate = (d: Date | undefined): string => {
    if (!d) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const parseDateForDisplay = (s: string | undefined): Date | undefined => {
    if (!s || typeof s !== 'string' || s.trim() === '') return undefined;
    try {
        const parts = s.split('-');
        if (parts.length === 3) {
            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10);
            const day = parseInt(parts[2], 10);
            if (isNaN(year) || isNaN(month) || isNaN(day)) return undefined;
            if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
            return new Date(year, month - 1, day);
        }
        if (s.includes('T')) {
            const datePart = s.split('T')[0];
            const dateParts = datePart.split('-');
            if (dateParts.length === 3) {
                const year = parseInt(dateParts[0], 10);
                const month = parseInt(dateParts[1], 10);
                const day = parseInt(dateParts[2], 10);
                if (isNaN(year) || isNaN(month) || isNaN(day)) return undefined;
                if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
                return new Date(year, month - 1, day);
            }
        }
        const d = new Date(s);
        return isNaN(d.getTime()) ? undefined : d;
    } catch {
        return undefined;
    }
};

export const safeFormatDate = (dateStr: string | undefined, formatStr: string): string => {
    const date = parseDateForDisplay(dateStr);
    if (!date || isNaN(date.getTime())) return '—';
    try {
        return format(date, formatStr);
    } catch {
        return '—';
    }
};

const parseTimeFromISO = (isoStr: string | undefined): string => {
    if (!isoStr) return '';
    try { return format(new Date(isoStr), 'HH:mm'); } catch { return ''; }
};

const getFabStatusInfo = (statusId: number | undefined) => {
    if (statusId === 0) return { className: 'bg-red-100 text-red-800', text: 'ON HOLD' };
    if (statusId === 1) return { className: 'bg-green-100 text-green-800', text: 'ACTIVE' };
    return { className: 'bg-accent text-foreground', text: 'LOADING' };
};

// ─── Subcomponents ──────────────────────────────────────────────────────────

const MiniProgress: React.FC<{ percent: number }> = ({ percent }) => {
    const p = Math.min(percent || 0, 100);
    const color =
        p === 100 ? '#4caf50' :
            p >= 75 ? '#2196f3' :
                p >= 50 ? '#ff9800' :
                    p >= 25 ? '#f44336' : '#9e9e9e';
    return (
        <div className="flex items-center gap-2 w-full">
            <div className="flex-1 bg-border rounded-full h-[6px] overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${p}%`, backgroundColor: color }} />
            </div>
            <span className="text-xs text-muted-foreground w-10 text-right shrink-0">{p.toFixed(2)}%</span>
        </div>
    );
};

const InfoRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
    <div className="flex flex-col gap-0.5">
        <span className="text-xs text-muted-foreground uppercase tracking-wide font-medium">{label}</span>
        <span className="text-sm text-text">{value || '—'}</span>
    </div>
);

const ShopEstDateField: React.FC<{ value: string | undefined; fabId: number; onSaved: () => void }> = ({
    value, fabId, onSaved,
}) => {
    const [updateFab] = useUpdateFabMutation();
    const [isEditing, setIsEditing] = useState(false);
    const [editedDate, setEditedDate] = useState<Date | undefined>(parseDateForDisplay(value));
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => { setEditedDate(parseDateForDisplay(value)); }, [value]);

    // date === null clears the date (P1-08): the job went wrong and nobody knows when the shop will get to it.
    const handleSave = async (date: Date | null | undefined = editedDate) => {
        setIsSaving(true);
        try {
            await updateFab({ id: fabId, data: { shop_est_completion_date: date ? formatDate(date) : null } }).unwrap();
            toast.success(date ? 'Shop est. completion date updated.' : 'Shop est. completion date cleared.');
            setIsEditing(false);
            onSaved();
        } catch (error: any) {
            // e.g. "Missing plans: EDGING, HANDWORK" when required shop activities aren't planned yet
            toast.error(error?.data?.message || error?.data?.detail?.message || 'Failed to update date.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isEditing) {
        return (
            <div className="space-y-2">
                <p className="text-xs text-muted-foreground uppercase tracking-wide font-normal">Shop Est. Completion</p>
                <DateTimePicker mode="date" value={editedDate} onChange={d => setEditedDate(d)} />
                <div className="flex gap-2">
                    <Button size="sm" className="flex-1 h-8 text-xs" onClick={() => handleSave()} disabled={isSaving}>
                        {isSaving ? <LoaderCircle className="h-3 w-3 animate-spin" /> : 'Save'}
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1 h-8 text-xs"
                        onClick={() => { setEditedDate(parseDateForDisplay(value)); setIsEditing(false); }}
                        disabled={isSaving}>
                        Cancel
                    </Button>
                </div>
                {value && (
                    <Button size="sm" variant="ghost" className="w-full h-8 text-xs text-destructive hover:text-destructive"
                        onClick={() => handleSave(null)} disabled={isSaving}>
                        Clear date
                    </Button>
                )}
            </div>
        );
    }

    return (
        <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground uppercase tracking-wide font-normal">Shop Est. Completion</span>
                <span className="text-sm font-medium text-text">
                    {safeFormatDate(value, 'MMM dd, yyyy')}
                </span>
            </div>
            <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-muted-foreground hover:text-text"
                onClick={() => setIsEditing(true)}>
                <Pencil className="h-3 w-3" />
            </Button>
        </div>
    );
};

interface PlanStageCardProps {
    plan: any;
    workstations?: any[];
    employees?: any[];
    totalPlans: number;
    onSaved?: () => void;
    disabled?: boolean;
    canEdit?: boolean;
}

// ─── Updated PlanStageCard with auto‑calculated end ────────────────────────
export const PlanStageCard: React.FC<PlanStageCardProps> = ({ plan, workstations, employees, totalPlans, onSaved, disabled = false, canEdit = false }) => {
    const [updateShopPlan] = useUpdateShopPlanMutation();
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [deleteShopPlan] = useDeleteShopPlanMutation();
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

    const { sections: planSections } = usePlanSections();
    const sectionInfo = planSections.find(s => s.id === plan.planning_section_id);
    const sectionLabel = sectionInfo?.plan_name ?? `Section ${plan.planning_section_id}`;

    const sequenceOptions = Array.from(
        { length: Math.max(3, totalPlans) },
        (_, i) => i + 1
    );

    const { data: workstationData, isLoading: isLoadingWorkstations } = useGetWorkStationByPlanningSectionsQuery(
        plan.planning_section_id,
        { skip: !plan.planning_section_id }
    );
    const workstationsForSection: any[] = workstationData?.workstations
        || (Array.isArray(workstationData) ? workstationData : []);

    // ─── Helper: create local DateTime ──────────────────────────────────────
    const createLocalDateTime = (date: Date | undefined, time: string): Date | null => {
        if (!date || !time) return null;
        const [hours, minutes] = time.split(':').map(Number);
        const year = date.getFullYear();
        const month = date.getMonth();
        const day = date.getDate();
        return new Date(year, month, day, hours, minutes);
    };

    // ─── Build initial draft from plan data ─────────────────────────────────
    const buildDraft = () => {
        const startDate = parseDateString(plan.scheduled_start_date?.split('T')[0]);
        const startTime = parseTimeFromISO(plan.scheduled_start_date);
        const hours = Number(plan.estimated_hours) || 0;
        let endDate = parseDateString(plan.scheduled_end_date?.split('T')[0]);
        let endTime = parseTimeFromISO(plan.scheduled_end_date);

        // If end date/time not set, compute from start + hours
        if (!endDate || !endTime) {
            const start = createLocalDateTime(startDate, startTime);
            if (start && hours > 0) {
                const computedEnd = addWorkingHours(start, hours);
                endDate = new Date(computedEnd.getFullYear(), computedEnd.getMonth(), computedEnd.getDate());
                endTime = `${String(computedEnd.getHours()).padStart(2, '0')}:${String(computedEnd.getMinutes()).padStart(2, '0')}`;
            } else {
                endDate = startDate;
                endTime = startTime;
            }
        }

        return {
            workstation_id: String(plan.workstation_id ?? ''),
            operator_id: String(plan.operator_id ?? ''),
            start_date: startDate,
            start_time: startTime,
            end_date: endDate,
            end_time: endTime,
            estimated_hours: plan.estimated_hours ? String(plan.estimated_hours) : '',
            notes: plan.notes ?? '',
            sequence: plan.sequence ?? 1,
        };
    };

    const [draft, setDraft] = useState(buildDraft);

    // ─── Patch function ──────────────────────────────────────────────────────
    const patch = (p: Partial<typeof draft>) => {
        setDraft(d => ({ ...d, ...p }));
    };

    // ─── Recalculate end from start + estimated hours ──────────────────────
    const recalcEnd = (startDate: Date | undefined, startTime: string, hours: number) => {
        const start = createLocalDateTime(startDate, startTime);
        if (!start || !hours || hours <= 0) {
            patch({ end_date: undefined, end_time: '' });
            return;
        }
        const computedEnd = addWorkingHours(start, hours);
        patch({
            end_date: new Date(computedEnd.getFullYear(), computedEnd.getMonth(), computedEnd.getDate()),
            end_time: `${String(computedEnd.getHours()).padStart(2, '0')}:${String(computedEnd.getMinutes()).padStart(2, '0')}`,
        });
    };

    // ─── Handlers ─────────────────────────────────────────────────────────────
    const handleEstimatedHoursChange = (value: string) => {
        const hours = Number(value);
        patch({ estimated_hours: value });
        if (!isNaN(hours) && hours > 0 && draft.start_date && draft.start_time) {
            recalcEnd(draft.start_date, draft.start_time, hours);
        } else {
            patch({ end_date: undefined, end_time: '' });
        }
    };

    const handleStartDateChange = (date: Date | undefined) => {
        patch({ start_date: date });
        const hours = Number(draft.estimated_hours);
        if (date && draft.start_time && hours > 0) {
            recalcEnd(date, draft.start_time, hours);
        } else {
            patch({ end_date: undefined, end_time: '' });
        }
    };

    const handleStartTimeChange = (value: string) => {
        patch({ start_time: value });
        const hours = Number(draft.estimated_hours);
        if (draft.start_date && value && hours > 0) {
            recalcEnd(draft.start_date, value, hours);
        } else {
            patch({ end_date: undefined, end_time: '' });
        }
    };

    // ─── Cancel ──────────────────────────────────────────────────────────────
    const handleCancel = () => {
        setDraft(buildDraft());
        setIsEditing(false);
    };

    // ─── Filter operators ──────────────────────────────────────────────────
    const selectedWorkstation = workstationsForSection.find(w => String(w.id) === draft.workstation_id);
    const allowedOperatorIds = selectedWorkstation?.operator_ids?.map(String) || [];
    const filteredEmployees = allowedOperatorIds.length > 0
        ? employees.filter(emp => allowedOperatorIds.includes(String(emp.id)))
        : [];

    useEffect(() => {
        if (draft.operator_id && allowedOperatorIds.length > 0 && !allowedOperatorIds.includes(draft.operator_id)) {
            patch({ operator_id: '' });
        }
    }, [draft.workstation_id]);

    // ─── Save ──────────────────────────────────────────────────────────────
    const handleSave = async () => {
        setIsSaving(true);
        try {
            const startDateStr = draft.start_date ? formatDate(draft.start_date) : '';
            const endDateStr = draft.end_date ? formatDate(draft.end_date) : startDateStr;
            const scheduledStart = startDateStr && draft.start_time ? `${startDateStr}T${draft.start_time}:00` : undefined;
            const scheduledEnd = endDateStr && draft.end_time ? `${endDateStr}T${draft.end_time}:00` : undefined;
            const estimatedHours = parseFloat(draft.estimated_hours) || 0;

            await updateShopPlan({
                plan_id: Number(plan.id),
                data: {
                    stage: {
                        planning_section_id: plan.planning_section_id,
                        workstation_id: Number(draft.workstation_id) || undefined,
                        operator_ids: draft.operator_id ? [Number(draft.operator_id)] : undefined,
                        estimated_hours: estimatedHours,
                        notes: draft.notes || undefined,
                        sequence: Number(draft.sequence) || 1,
                        ...(scheduledStart && { scheduled_start: scheduledStart }),
                        ...(scheduledEnd && { scheduled_end: scheduledEnd }),
                    },
                },
            } as any).unwrap();

            toast.success(`${sectionLabel} updated.`);
            setIsEditing(false);
            onSaved();
        } catch {
            // toast.error('Failed to save changes.');
        } finally {
            setIsSaving(false);
        }
    };

    // ─── Delete ──────────────────────────────────────────────────────────────
    const handleDeleteClick = () => { setDeleteConfirmOpen(true); };
    const handleDeleteConfirm = async () => {
        setIsDeleting(true);
        try {
            await deleteShopPlan(plan.id).unwrap();
            toast.success('Plan deleted successfully.');
            onSaved();
        } catch (error: any) {
            // toast.error(error?.data?.message || 'Failed to delete plan.');
        } finally {
            setIsDeleting(false);
            setDeleteConfirmOpen(false);
        }
    };

    // ─── Read‑only display values ──────────────────────────────────────────
    const wsName = workstations.find(w => String(w.id) === String(plan.workstation_id))?.name
        || workstations.find(w => String(w.id) === String(plan.workstation_id))?.workstation_name
        || '—';
    const opName = (() => {
        const emp = employees.find(e => String(e.id) === String(plan.operator_id));
        if (!emp) return '—';
        return `${emp.first_name || emp.name || ''} ${emp.last_name || ''}`.trim() || emp.email || '—';
    })();

    const planPct = plan.work_percentage || 0;
    const effectiveDisabled = disabled || !canEdit;

    return (
        <>
            <Card className="border border-border shadow-sm">
                <CardHeader className="py-3 px-4 border-b border-border flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Badge
                            className="text-xs font-semibold px-2 py-0.5"
                            style={{
                                backgroundColor: planPct === 100 ? '#dcfce7' : '#f0f4e8',
                                color: planPct === 100 ? '#166534' : '#4b6a05',
                                border: 'none',
                            }}
                        >
                            {sectionLabel}
                        </Badge>
                        {planPct === 100 && <CheckCircle2 className="h-4 w-4 text-green-500" />}
                    </div>

                    <div className="flex items-center gap-2">
                        {isEditing ? (
                            <Select value={String(draft.sequence)} onValueChange={v => patch({ sequence: v })}>
                                <SelectTrigger className="h-7 w-auto text-xs border-border">
                                    <SelectValue placeholder="Seq" />
                                </SelectTrigger>
                                <SelectContent className="max-h-[200px] overflow-y-auto">
                                    {sequenceOptions.map(num => (
                                        <SelectItem key={num} value={String(num)}>Seq: {num}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : (
                            <>
                                <Badge variant="outline" className="text-xs font-normal">
                                    Seq: {plan.sequence ?? null}
                                </Badge>
                                {!effectiveDisabled && (
                                    <Button
                                        variant="ghost" size="icon"
                                        className="h-7 w-7 text-text-foreground hover:text-secondary-foreground"
                                        onClick={() => setIsEditing(true)}
                                    >
                                        <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                )}
                                {!isEditing && !effectiveDisabled && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-red-500 hover:text-red-700"
                                        onClick={handleDeleteClick}
                                        disabled={isDeleting}
                                    >
                                        {isDeleting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                    </Button>
                                )}
                            </>
                        )}
                    </div>
                </CardHeader>

                <CardContent className="pt-4 px-4 pb-4">
                    {isEditing ? (
                        <div className="flex flex-col gap-4">
                            {/* Workstation */}
                            <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Workstation</Label>
                                <Select
                                    value={draft.workstation_id}
                                    onValueChange={v => patch({ workstation_id: v, operator_id: '' })}
                                    disabled={isLoadingWorkstations || effectiveDisabled}
                                >
                                    <SelectTrigger className="h-[38px] border-border text-sm">
                                        <SelectValue
                                            placeholder={
                                                isLoadingWorkstations
                                                    ? 'Loading workstations…'
                                                    : workstationsForSection.length === 0
                                                        ? 'No workstations for this stage'
                                                        : 'Select workstation'
                                            }
                                        />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-[200px] overflow-y-auto">
                                        {workstationsForSection.length === 0 ? (
                                            <div className="px-3 py-2 text-sm text-muted-foreground">
                                                No workstations assigned to this stage
                                            </div>
                                        ) : (
                                            workstationsForSection.map((ws: any) => (
                                                <SelectItem key={ws.id} value={String(ws.id)}>
                                                    {ws.name}
                                                </SelectItem>
                                            ))
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Operator */}
                            <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Operator</Label>
                                <Select
                                    value={draft.operator_id}
                                    onValueChange={v => patch({ operator_id: v })}
                                    disabled={!draft.workstation_id || effectiveDisabled}
                                >
                                    <SelectTrigger className="h-[38px] border-border text-sm">
                                        <SelectValue
                                            placeholder={
                                                !draft.workstation_id
                                                    ? 'Select a workstation first'
                                                    : filteredEmployees.length === 0
                                                        ? 'No operators assigned to this workstation'
                                                        : 'Select operator'
                                            }
                                        />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-[200px] overflow-y-auto">
                                        {filteredEmployees.length === 0 ? (
                                            <div className="px-3 py-2 text-sm text-muted-foreground">
                                                No operators assigned to this workstation
                                            </div>
                                        ) : (
                                            filteredEmployees.map((emp: any) => (
                                                <SelectItem key={emp.id} value={String(emp.id)}>
                                                    {`${emp.first_name || emp.name || ''} ${emp.last_name || ''}`.trim() || emp.email}
                                                </SelectItem>
                                            ))
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Estimated Hours */}
                            <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Estimated Hours</Label>
                                <Input
                                    type="number"
                                    min="0.25"
                                    step="0.25"
                                    value={draft.estimated_hours ?? ''}
                                    onChange={e => handleEstimatedHoursChange(e.target.value)}
                                    placeholder="e.g. 2.5"
                                    className="h-[38px] border-border text-sm"
                                    disabled={effectiveDisabled}
                                />
                            </div>

                            {/* Start Date */}
                            <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Start Date</Label>
                                <DateTimePicker
                                    mode="date"
                                    value={draft.start_date}
                                    onChange={handleStartDateChange}
                                    disabled={effectiveDisabled}
                                />
                            </div>

                            {/* Start Time */}
                            <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Start Time</Label>
                                <Select value={draft.start_time} onValueChange={handleStartTimeChange} disabled={effectiveDisabled}>
                                    <SelectTrigger className="h-[38px] border-border text-sm">
                                        <SelectValue placeholder="Select start" />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-[200px] overflow-y-auto">
                                        {WORKING_TIME_SLOTS.map(s => (
                                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* End Date - disabled */}
                            <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">End Date (auto)</Label>
                                <DateTimePicker
                                    mode="date"
                                    value={draft.end_date}
                                    onChange={() => { }}
                                    disabled={true}
                                />
                            </div>

                            {/* End Time - disabled */}
                            <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">End Time (auto)</Label>
                                <Select value={draft.end_time} onValueChange={() => { }} disabled>
                                    <SelectTrigger className="h-[38px] border-border text-sm bg-muted cursor-not-allowed">
                                        <SelectValue placeholder="Auto‑calculated" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {WORKING_TIME_SLOTS.map(s => (
                                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Notes */}
                            <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Notes</Label>
                                <Textarea
                                    value={draft.notes}
                                    onChange={e => patch({ notes: e.target.value })}
                                    placeholder="Add notes..."
                                    className="min-h-[72px] resize-none text-sm border-border"
                                    disabled={effectiveDisabled}
                                />
                            </div>

                            {/* Save / Cancel buttons */}
                            <div className="flex gap-2 pt-1">
                                <Button size="sm" className="flex-1" onClick={handleSave} disabled={isSaving || effectiveDisabled}>
                                    {isSaving
                                        ? <><LoaderCircle className="h-3.5 w-3.5 mr-1.5 animate-spin" />Saving…</>
                                        : <><Save className="h-3.5 w-3.5 mr-1.5" />Save</>}
                                </Button>
                                <Button variant="outline" size="sm" className="flex-1" onClick={handleCancel} disabled={isSaving}>
                                    <X className="h-3.5 w-3.5 mr-1.5" />Cancel
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-3">
                            <MiniProgress percent={planPct} />
                            <Separator className="my-0.5" />
                            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                                <InfoRow label="Workstation" value={wsName} />
                                <InfoRow label="Operator" value={opName} />
                                <InfoRow
                                    label="Scheduled Start"
                                    value={plan.scheduled_start_date
                                        ? format(new Date(plan.scheduled_start_date), 'MMM dd, yyyy HH:mm')
                                        : '—'}
                                />
                                <InfoRow
                                    label="Est. Hours"
                                    value={plan.estimated_hours ? `${plan.estimated_hours}h` : '—'}
                                />
                            </div>
                            {plan.notes && (
                                <p className="text-xs text-muted-foreground bg-muted border border-border rounded px-2.5 py-1.5 mt-0.5">
                                    {plan.notes}
                                </p>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Popup
                isOpen={deleteConfirmOpen}
                onClose={() => setDeleteConfirmOpen(false)}
                title="Delete Plan"
                description={`Are you sure you want to delete the plan for stage "${sectionLabel}"? This action cannot be undone.`}
                centered
                className="h-auto"
            >
                <div className="flex justify-end space-x-3 my-3">
                    <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)} className="w-[200px]">
                        Cancel
                    </Button>
                    <Button variant="destructive" onClick={handleDeleteConfirm} disabled={isDeleting} className="w-[140px]">
                        {isDeleting ? 'Deleting…' : 'Delete'}
                    </Button>
                </div>
            </Popup>
        </>
    );
};

// ─── Loading / Error helpers ──────────────────────────────────────────────

const LoadingSkeleton = () => (
    <div className="flex flex-col min-h-screen">
        <div className="sticky top-0 z-10 bg-background border-b px-4 sm:px-6 lg:px-8 py-3">
            <Skeleton className="h-8 w-72 mb-1" />
            <Skeleton className="h-4 w-48" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start mt-6 px-4 sm:px-6 lg:px-8">
            <div className="lg:col-span-2 space-y-6">
                <Card><CardHeader><Skeleton className="h-6 w-40" /></CardHeader><CardContent><Skeleton className="h-48 w-full" /></CardContent></Card>
                <div className="grid grid-cols-3 gap-4">{Array(3).fill(null).map((_, i) => <Skeleton key={i} className="h-64 w-full rounded-lg" />)}</div>
            </div>
            <Skeleton className="h-[600px] w-full" />
        </div>
    </div>
);

const ErrorAlert = ({ error }: { error: any }) => (
    <div className="flex flex-col min-h-screen">
        <div className="sticky top-0 z-10 bg-background border-b px-4 sm:px-6 lg:px-8 py-3">
            <ToolbarHeading title="Error loading FAB" description="Could not load Fab details" />
        </div>
        <div className="p-6">
            <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{error ? `Failed to load FAB data: ${JSON.stringify(error)}` : 'Failed to load FAB data'}</AlertDescription>
            </Alert>
        </div>
    </div>
);

const NotFoundAlert = () => (
    <div className="flex flex-col min-h-screen">
        <div className="sticky top-0 z-10 bg-background border-b px-4 sm:px-6 lg:px-8 py-3">
            <ToolbarHeading title="Not Found" description="FAB record not found" />
        </div>
        <div className="p-6">
            <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Not Found</AlertTitle>
                <AlertDescription>FAB record not found.</AlertDescription>
            </Alert>
        </div>
    </div>
);

// ─── Main Component ─────────────────────────────────────────────────────────

const FabDetailsPage = () => {
    const { fabId } = useParams<{ fabId: string }>();

    const { data: fabResponse, isLoading, isError, error, refetch } = useGetFabByIdQuery(
        Number(fabId), { skip: !fabId }
    );
    const [createFabNote] = useCreateFabNoteMutation();
    const [createShopRevision] = useCreateShopRevisionMutation();
    const [uploadToShopRevision] = useAddFilesToShopRevisionMutation();
    const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
    const [fileToDelete, setFileToDelete] = useState<{ id: string; name: string } | null>(null);
    const [deleteFile, { isLoading: isDeleting }] = useDeleteFileMutation();

    const currentUser = useSelector((s: any) => s.user.user);
    const currentOperatorId = currentUser?.employee_id || currentUser?.id || 0;

    const { data: workstationsData } = useGetWorkstationsQuery();
    const workstations: any[] = workstationsData?.data || (Array.isArray(workstationsData) ? workstationsData : []);

    const { data: employeesData } = useGetEmployeesQuery();
    const employees: any[] = employeesData?.data || (Array.isArray(employeesData) ? employeesData : []);

    const { sections: planSections } = usePlanSections();

    const fab = fabResponse?.data ?? fabResponse;
    const numericFabId = Number(fabId);
    const { data: fabRevisionsData, isLoading: isRevisionsLoading, refetch: refetchRevisions } = useGetShopRevisionsByFabIdQuery(numericFabId, {
        skip: !numericFabId,
    });
    const cncLinFtNum = fab?.cnc_linft || 0;
    const cncDataExists = fab?.cnc_data?.is_completed;
    const showCncWarning = cncLinFtNum > 0 && !cncDataExists;
    const revisions: any[] = Array.isArray(fabRevisionsData) ? fabRevisionsData : [];
    const hasPendingShopRevision = revisions.some((rev: any) => !rev.revision_completed);

    const isSuperAdmin = useIsSuperAdmin();
    const permissions = usePermission('Shop Planning');
    const canManagePlans = isSuperAdmin || permissions.can_create;
    const canEditPlans = canManagePlans && !hasPendingShopRevision;

    const [selectedRevisionId, setSelectedRevisionId] = useState<number | null>(null);
    const selectedRevision = revisions.find((rev: any) => rev.id === selectedRevisionId) || revisions[0] || null;

    const [showRevisionDialog, setShowRevisionDialog] = useState(false);
    const [revisionNote, setRevisionNote] = useState('');
    const [revisionType, setRevisionType] = useState('');
    const [isCreatingRevision, setIsCreatingRevision] = useState(false);

    const [showShopUploadModal, setShowShopUploadModal] = useState(false);

    const [activeFile, setActiveFile] = useState<UnifiedFile | null>(null);
    const [showCreatePlanModal, setShowCreatePlanModal] = useState(false);

    const [fabNotesOpen, setFabNotesOpen] = useState(false);
    const [showNoteInput, setShowNoteInput] = useState(false);
    const [noteText, setNoteText] = useState('');
    const [isSubmittingNote, setIsSubmittingNote] = useState(false);

    // ─── File deletion handler ──────────────────────────────────────────────
    const handleDeleteFile = async (file: any) => {
        const fileId = typeof file === 'string' ? file : (file?.id || file?.file_id);
        if (!fileId) {
            toast.error('Could not determine file ID');
            return;
        }
        try {
            await deleteFile({ file_id: Number(fileId) }).unwrap();
            toast.success('File deleted successfully');
            refetchRevisions();
        } catch (error: any) {
            toast.error(error?.data?.message || 'Failed to delete file');
        }
    };
    const handleDeleteClick = (file: UnifiedFile) => {
        setFileToDelete({ id: String(file.id), name: file.name });
        setDeleteConfirmationOpen(true);
    };

    const handleDeleteConfirm = async () => {
        if (!fileToDelete) return;
        try {
            await deleteFile({ file_id: fileToDelete.id }).unwrap();
            toast.success('File deleted successfully');
            refetch(); // refresh all data
        } catch (error: any) {
            toast.error(error?.data?.message || 'Failed to delete file');
        } finally {
            setDeleteConfirmationOpen(false);
            setFileToDelete(null);
        }
    };

    const handleDeleteCancel = () => {
        setDeleteConfirmationOpen(false);
        setFileToDelete(null);
    };

    // ─── File sources ──────────────────────────────────────────────────────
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

        if (fab.operator_files?.length) {
            sources.push({ kind: 'raw', data: toUnifiedFiles(fab.operator_files) });
        }

        const shopRevisionFiles: any[] = [];
        (fab.shop_revisions || []).forEach((rev: any) => {
            if (rev.files?.length) {
                shopRevisionFiles.push(...rev.files);
            }
        });
        if (shopRevisionFiles.length) {
            sources.push({ kind: 'raw', data: toUnifiedFiles(shopRevisionFiles) });
        }

        return sources;
    })();

    const totalFileCount = fileSources.reduce((count, source) => count + (source.kind === 'raw' ? source.data.length : 0), 0);

    // ─── Other handlers ────────────────────────────────────────────────────

    const handleAddNote = async () => {
        if (!noteText.trim()) { toast.warning('Note cannot be empty.'); return; }
        setIsSubmittingNote(true);
        try {
            await createFabNote({ fab_id: Number(fabId), note: noteText.trim(), stage: 'shop_status' }).unwrap();
            toast.success('Note added.');
            setNoteText('');
            setShowNoteInput(false);
            refetch();
        } catch {
            // toast.error('Failed to add note.');
        } finally {
            setIsSubmittingNote(false);
        }
    };

    const handleCreateShopRevision = async () => {
        if (!revisionNote.trim()) {
            toast.warning('Revision note cannot be empty.');
            return;
        }
        setIsCreatingRevision(true);
        try {
            await createShopRevision({
                fab_id: numericFabId,
                revision_note: revisionNote.trim(),
                shop_revision_type: revisionType,
                requested_by: currentOperatorId,
                assigned_to: currentOperatorId,
                revision_completed: false,
            }).unwrap();
            toast.success('Shop revision created.');
            setRevisionNote('');
            setRevisionType('');
            setShowRevisionDialog(false);
            refetch();
            refetchRevisions();
        } catch (error: any) {
            toast.error(error?.data?.message || 'Failed to create shop revision.');
        } finally {
            setIsCreatingRevision(false);
        }
    };

    const handleUploadComplete = () => {
        setShowShopUploadModal(false);
        refetchRevisions();
        refetch();
        toast.success('Files uploaded successfully');
    };

    const handleFileClick = (file: UnifiedFile) => setActiveFile(file);

    const canUpload = !!selectedRevision && !selectedRevision.revision_completed && canManagePlans && !!selectedRevision.id;

    const jobNameLink = fab?.job_details?.id ? `/job/details/${fab.job_details.id}` : '#';
    const jobNumberLink = fab?.job_details?.job_number
        ? `https://alphagraniteaustin.moraware.net/sys/search?search=${fab.job_details.job_number}`
        : '#';
    const statusInfo = getFabStatusInfo(fab?.status_id);

    // ─── Compute schedule warning ──────────────────────────────────────────
    const estCompletionDate = parseDateForDisplay(fab?.shop_est_completion_date);
    const scheduleDateStrings: { label: string; date: Date | undefined }[] = [];

    if (fab) {
        const addDate = (label: string, value: string | undefined) => {
            const parsed = parseDateForDisplay(value);
            if (parsed) scheduleDateStrings.push({ label, date: parsed });
        };
        addDate('Shop Suggested', fab.estimated_completion_date);
        addDate('Shop Date Scheduled', fab.shop_date_schedule);
        // Plans
        (fab.plans || []).forEach((plan: any) => {
            if (plan.scheduled_start_date) {
                const parsed = parseDateForDisplay(plan.scheduled_start_date);
                if (parsed) {
                    const section = planSections.find(s => s.id === plan.planning_section_id);
                    const label = section ? `${section.plan_name} Start` : 'Plan Start';
                    scheduleDateStrings.push({ label, date: parsed });
                }
            }
        });
    }

    const lateDates = scheduleDateStrings.filter(({ date }) => {
        if (!estCompletionDate || !date) return false;
        return date > estCompletionDate;
    });

    // Installation must happen after the shop finishes, so only flag it when it's earlier
    const installDate = parseDateForDisplay(fab?.installation_date);
    const installBeforeCompletion = !!(estCompletionDate && installDate && installDate < estCompletionDate);

    const showDateWarning = estCompletionDate && (lateDates.length > 0 || installBeforeCompletion);

    // ─── Render ──────────────────────────────────────────────────────────────

    if (isLoading) return <LoadingSkeleton />;
    if (isError) return <ErrorAlert error={error} />;
    if (!fab) return <NotFoundAlert />;

    const plans: any[] = [...(fab.plans || [])].sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
    const fabNotes: any[] = fab.fab_notes || [];

    const jobInfo = [
        { label: 'FAB ID', value: <Link to={`/sales/${fab.id}`} className="text-primary hover:underline">{fab.id}</Link> },
        { label: 'FAB Type', value: <span className="uppercase">{fab.fab_type || 'N/A'}</span> },
        { label: 'Account', value: fab.account_name || 'N/A' },
        { label: 'Job Name', value: fab.job_details?.name || 'N/A' },
        { label: 'Job #', value: fab.job_details?.id ? <Link to={`/job/details/${fab.job_details.id}`} className="text-primary hover:underline">{fab.job_details.job_number}</Link> : (fab.job_details?.job_number || 'N/A') },
        { label: 'Area', value: fab.input_area || 'N/A' },
        { label: 'Stone Type', value: fab.stone_type_name || 'N/A' },
        { label: 'Stone Color', value: fab.stone_color_name || 'N/A' },
        { label: 'Stone Thickness', value: fab.stone_thickness_value || 'N/A' },
        { label: 'Edge', value: fab.edge_name || 'N/A' },
        { label: 'No. of Pieces', value: String(fab.no_of_pieces || 0) },
        { label: 'Total Sq Ft', value: fab.total_sqft ? `${Number(fab.total_sqft).toFixed(2)} SF` : 'N/A' },
        { label: 'Sales Person', value: fab.sales_person_name || 'N/A' },
        { label: 'Current Stage', value: fab.shop_current_stage ? `${(fab.current_stage || 'N/A').toUpperCase()} (${fab.shop_current_stage.toUpperCase()})` : (fab.current_stage || 'N/A').toUpperCase() },
        { label: '% Complete', value: `${(fab.percentage_completion || 0).toFixed(2)}%` },
    ];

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
                                        <a href={jobNumberLink} className="hover:underline text-secondary-foreground" target="_blank" rel="noreferrer">
                                            {fab?.job_details?.job_number || fab?.job_id}
                                        </a>
                                    </div>
                                }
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

            {/* ─── SCHEDULE WARNING BANNER ─────────────────────────────────── */}
            {showDateWarning && (
                <div className="px-4 sm:px-6 lg:px-8 mt-4">
                    <Alert variant="destructive" className="border-red-500 bg-red-50">
                        <AlertCircle className="h-5 w-5 text-red-600" />
                        <AlertTitle className="text-red-800 font-bold text-base">
                            Schedule Conflict Detected
                        </AlertTitle>
                        <AlertDescription className="text-red-700">
                            {lateDates.length > 0 && (
                                <>
                                    <p className="font-medium">
                                        The following scheduled dates are <strong>after</strong> the estimated completion date (
                                        <span className="font-bold">{safeFormatDate(fab.shop_est_completion_date, 'MMM dd, yyyy')}</span>):
                                    </p>
                                    <ul className="list-disc list-inside mt-1 space-y-0.5">
                                        {lateDates.map(({ label, date }) => (
                                            <li key={label}>
                                                <span className="font-semibold">{label}:</span> {format(date!, 'MMM dd, yyyy')}
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            )}
                            {installBeforeCompletion && (
                                <p className={`font-medium ${lateDates.length > 0 ? 'mt-2' : ''}`}>
                                    The <span className="font-semibold">Installation Date</span> ({format(installDate!, 'MMM dd, yyyy')}) is <strong>before</strong> the estimated completion date (
                                    <span className="font-bold">{safeFormatDate(fab.shop_est_completion_date, 'MMM dd, yyyy')}</span>).
                                </p>
                            )}
                            <p className="mt-2 text-sm font-medium">
                                Please adjust the schedule or update the estimated completion date to avoid conflicts.
                            </p>
                        </AlertDescription>
                    </Alert>
                </div>
            )}

            {/* Main content grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start mt-6 px-4 sm:px-6 lg:px-8">
                {/* LEFT 2/3 */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Job Information Card */}
                    <Card>
                        <CardHeader><CardTitle>Fab details</CardTitle></CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-y-6 gap-x-4">
                                {jobInfo.map((item, i) => <InfoRow key={i} label={item.label} value={item.value} />)}
                            </div>
                        </CardContent>
                    </Card>

                    {/* FAB Files Card */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-foreground leading-[32px] text-2xl font-bold">
                                FAB Files
                                {totalFileCount > 0 && <span className="ml-2 text-base font-normal text-placeholder">({totalFileCount})</span>}
                            </CardTitle>
                            <p className="text-sm text-secondary-foreground">
                                Drafting, SlabSmith, CNC, Sales CT, Operator, and Shop Revision files
                            </p>
                        </CardHeader>
                        <CardContent>
                            <FileGallery
                                sources={fileSources}
                                onFileClick={handleFileClick}
                                defaultLayout="card"
                                emptyMessage="No files have been uploaded for this FAB yet."
                                onDeleteFile={handleDeleteClick}
                                showDeleteButton={true}
                            />
                        </CardContent>
                    </Card>

                    {/* Plans Card */}
                    <Card>
                        <CardHeader className="border-b pb-4">
                            <div className="flex items-center justify-between w-full flex-wrap">
                                <div>
                                    <CardTitle>Plans by Stage</CardTitle>
                                    {plans.length > 0 && (
                                        <p className="text-sm text-muted-foreground mt-1">
                                            {plans.length} stage{plans.length !== 1 ? 's' : ''} · click the pencil on any card to edit
                                        </p>
                                    )}
                                    {hasPendingShopRevision && (
                                        <p className="text-sm text-amber-700 mt-2">
                                            A pending shop revision exists. Plan edits and new plan creation are disabled until the revision is resolved.
                                        </p>
                                    )}
                                </div>
                                <div>
                                    {showCncWarning && (
                                        <Badge variant="destructive" className="mr-2">
                                            <Info className="h-4 w-4 shrink-0" />
                                            <span>CNC Programming not complete.</span>
                                        </Badge>
                                    )}
                                    <Button
                                        size="sm"
                                        onClick={() => setShowCreatePlanModal(true)}
                                        className="bg-green-600 hover:bg-green-700"
                                        disabled={!canEditPlans}
                                    >
                                        <Plus className="h-4 w-4 mr-1" />
                                        Create Plan
                                    </Button>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-6">
                            {plans.length === 0 ? (
                                <p className="text-sm text-muted-foreground text-center py-8">No plans assigned to this FAB.</p>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                                    {plans.map((plan: any) => (
                                        <PlanStageCard
                                            key={plan.id}
                                            plan={plan}
                                            workstations={workstations}
                                            employees={employees}
                                            totalPlans={plans.length}
                                            onSaved={refetch}
                                            disabled={hasPendingShopRevision}
                                            canEdit={canEditPlans}
                                        />
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* FAB Notes Card */}
                    <Card>
                        <Collapsible open={fabNotesOpen} onOpenChange={setFabNotesOpen}>
                            <CollapsibleTrigger asChild>
                                <CardHeader className="cursor-pointer select-none hover:bg-muted/30 transition-colors rounded-t-lg">
                                    <div className="flex items-center justify-between">
                                        <CardTitle className="flex items-center gap-2">
                                            <MessageSquare className="h-4 w-4 text-muted-foreground" />
                                            FAB Notes
                                            {fabNotes.length > 0 && <Badge variant="secondary" className="text-xs font-normal ml-1">{fabNotes.length}</Badge>}
                                        </CardTitle>
                                        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${fabNotesOpen ? 'rotate-180' : ''}`} />
                                    </div>
                                </CardHeader>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                                <CardContent className="pt-0 pb-5">
                                    <Separator className="mb-4" />
                                    <div className="flex justify-end mb-3">
                                        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setShowNoteInput(v => !v)}>
                                            {showNoteInput ? <><X className="h-3 w-3 mr-1" />Cancel</> : <><Pencil className="h-3 w-3 mr-1" />Add Note</>}
                                        </Button>
                                    </div>
                                    {showNoteInput && (
                                        <div className="space-y-2 mb-4">
                                            <Textarea placeholder="Type your note here..." className="min-h-[90px] resize-none" value={noteText} onChange={e => setNoteText(e.target.value)} />
                                            <div className="flex justify-end gap-2">
                                                <Button variant="outline" size="sm" onClick={() => { setShowNoteInput(false); setNoteText(''); }}>Cancel</Button>
                                                <Button size="sm" onClick={handleAddNote} disabled={isSubmittingNote}>{isSubmittingNote ? 'Saving...' : 'Save Note'}</Button>
                                            </div>
                                            <Separator />
                                        </div>
                                    )}
                                    {fabNotes.length === 0 ? (
                                        <p className="text-sm text-muted-foreground text-center py-4">No notes yet.</p>
                                    ) : (
                                        <div className="space-y-4">
                                            {fabNotes.map((note: any, i: number) => {
                                                const cfg = noteStageConfig[note.stage || 'general'] || noteStageConfig.general;
                                                const avatar = note.created_by_name?.charAt(0).toUpperCase() || 'U';
                                                const author = note.created_by_name || 'Unknown';
                                                const timestamp = note.created_at ? new Date(note.created_at).toLocaleDateString() : 'Unknown date';
                                                return (
                                                    <div key={note.id || i} className="flex gap-3">
                                                        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-accent flex items-center justify-center text-xs font-medium text-secondary-foreground">
                                                            {avatar}
                                                        </div>
                                                        <div className="flex-1 space-y-1">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="text-sm font-medium text-foreground">{author}</span>
                                                                <span className="text-xs text-muted-foreground">{timestamp}</span>
                                                            </div>
                                                            <div className="text-sm text-secondary-foreground">
                                                                <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${cfg.color} bg-accent mr-2`}>
                                                                    {cfg.label}
                                                                </span>
                                                                <span className="text-muted-foreground">{note.note || '—'}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </CardContent>
                            </CollapsibleContent>
                        </Collapsible>
                    </Card>
                </div>

                {/* RIGHT SIDEBAR */}
                <div className="border-l space-y-6">
                    <Card className="border border-border shadow-sm rounded-none border-l-0 border-t-0 border-r-0">
                        <CardHeader className="pb-3 border-b border-border">
                            <CardTitle className="text-sm font-semibold text-secondary-foreground flex items-center gap-2">
                                <CalendarDays className="h-4 w-4 text-text-foreground" />
                                Estimated Completion Date
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4">
                            <ShopEstDateField value={fab.shop_est_completion_date} fabId={Number(fabId)} onSaved={refetch} />
                        </CardContent>
                    </Card>

                    <Card className="border border-border shadow-sm rounded-none border-l-0 border-t-0 border-r-0">
                        <CardHeader className="pb-3 border-b border-border">
                            <CardTitle className="text-sm font-semibold text-secondary-foreground flex items-center gap-2">
                                <CalendarDays className="h-4 w-4 text-text-foreground" />
                                Shop Suggested Date
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4">
                            <InfoRow label="Shop Suggested Date" value={safeFormatDate(fab.estimated_completion_date, 'MMM dd, yyyy')} />
                        </CardContent>
                    </Card>

                    <Card className="border border-border shadow-sm rounded-none border-l-0 border-t-0 border-r-0">
                        <CardHeader className="pb-3 border-b border-border">
                            <CardTitle className="text-sm font-semibold text-secondary-foreground flex items-center gap-2">
                                <Clock className="h-4 w-4 text-text-foreground" />
                                Schedule Dates
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4 flex flex-col gap-3">
                            <InfoRow label="Shop Date Schedule" value={safeFormatDate(fab.shop_date_schedule, 'MMM dd, yyyy')} />
                            <InfoRow label="Install Date" value={safeFormatDate(fab.installation_date, 'MMM dd, yyyy')} />
                            {plans.map((plan: any) => {
                                const section = planSections.find(s => s.id === plan.planning_section_id);
                                if (!section || !plan.scheduled_start_date) return null;
                                return <InfoRow key={plan.id} label={`${section.plan_name} Date`} value={safeFormatDate(plan.scheduled_start_date, 'MMM dd, yyyy')} />;
                            })}
                        </CardContent>
                    </Card>

                    <Card className="border border-border shadow-sm rounded-none border-l-0 border-t-0 border-r-0">
                        <CardHeader className="pb-3 border-b border-border">
                            <CardTitle className="text-sm font-semibold text-secondary-foreground flex items-center gap-2">
                                <CalendarDays className="h-4 w-4 text-text-foreground" />
                                Shop Revisions
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-4">
                            <Button
                                onClick={() => setShowRevisionDialog(true)}
                                className="w-full bg-[#7a9705] hover:bg-[#6a8505] text-white"
                                size="sm"
                                disabled={hasPendingShopRevision}
                            >
                                <Plus className="h-4 w-4 mr-2" /> Create Shop Revision
                            </Button>

                            {isRevisionsLoading ? (
                                <p className="text-sm text-muted-foreground">Loading revision history...</p>
                            ) : revisions.length === 0 ? (
                                <p className="text-sm text-muted-foreground">No revisions exist for this FAB yet.</p>
                            ) : (
                                <div className="space-y-2">
                                    {revisions.map((revision: any) => (
                                        <button
                                            key={revision.id}
                                            type="button"
                                            className={`w-full text-left border rounded-md p-3 transition ${selectedRevision?.id === revision.id ? 'border-green-600 bg-green-50/50' : 'border-border'}`}
                                            onClick={() => setSelectedRevisionId(revision.id)}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="font-medium text-sm">Revision #{revision.id}</p>
                                                <span className={`text-xs ${revision.revision_completed ? 'text-green-700' : 'text-orange-700'}`}>
                                                    {revision.revision_completed ? 'Completed' : 'Pending'}
                                                </span>
                                            </div>
                                            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{revision.revision_note || 'No note provided.'}</p>
                                            {revision.revision_feedback && (
                                                <p className="text-sm text-foreground mt-1 line-clamp-2">
                                                    <span className="font-medium">Feedback:</span> {revision.revision_feedback}
                                                </p>
                                            )}
                                            <p className="text-xs text-placeholder mt-1">Requested by: {revision.requested_by_name || revision.requested_by || 'Unknown'}</p>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="border border-border shadow-sm rounded-none border-l-0 border-t-0 border-r-0">
                        <CardHeader className="pb-3 border-b border-border">
                            <CardTitle className="text-sm font-semibold text-secondary-foreground flex items-center gap-2">
                                <Clock className="h-4 w-4 text-text-foreground" />
                                Revision Details
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-4">
                            {!selectedRevision ? (
                                <p className="text-sm text-muted-foreground">Select a revision to view details.</p>
                            ) : (
                                <>
                                    {selectedRevision.created_at && (
                                        <SCTTimer
                                            startTime={selectedRevision.created_at}
                                            endTime={selectedRevision.revision_completed ? selectedRevision.completed_at || null : null}
                                            text="Time in Shop Revision:"
                                        />
                                    )}
                                    <InfoRow label="FAB ID" value={selectedRevision.fab_id || '—'} />
                                    <InfoRow label="Revision Type" value={selectedRevision.shop_revision_type || '—'} />
                                    <InfoRow label="Revision Note" value={selectedRevision.revision_note || '—'} />
                                    <InfoRow label="Requested By" value={selectedRevision.requested_by_name || selectedRevision.requested_by || '—'} />
                                    <InfoRow label="Created At" value={selectedRevision.created_at ? format(new Date(selectedRevision.created_at), 'MMM dd, yyyy h:mm a') : '—'} />
                                    {selectedRevision.revision_completed && selectedRevision.completed_at && (
                                        <InfoRow label="Completed At" value={format(new Date(selectedRevision.completed_at), 'MMM dd, yyyy h:mm a')} />
                                    )}
                                    <InfoRow label="Status" value={selectedRevision.revision_completed ? <span className="text-green-700">Completed</span> : <span className="text-orange-700">Pending</span>} />
                                    {selectedRevision.revision_feedback && <InfoRow label="Feedback" value={selectedRevision.revision_feedback} />}

                                    {canUpload && (
                                        <Button
                                            onClick={() => {
                                                if (!selectedRevision || !selectedRevision.id) {
                                                    toast.error('No valid revision selected');
                                                    return;
                                                }
                                                setShowShopUploadModal(true);
                                            }}
                                            className="w-full mt-2 bg-blue-600 hover:bg-blue-700 text-white"
                                            size="sm"
                                        >
                                            <Upload className="h-4 w-4 mr-2" />
                                            Upload Files to Revision
                                        </Button>
                                    )}
                                </>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* ─── Modals ────────────────────────────────────────────────────── */}

            {activeFile && (
                <div className="fixed inset-0 z-50 bg-background overflow-auto">
                    <FileViewer file={activeFile} onClose={() => setActiveFile(null)} />
                </div>
            )}

            <Dialog open={showRevisionDialog} onOpenChange={setShowRevisionDialog}>
                <DialogContent
                    onClose={() => {
                        setShowRevisionDialog(false);
                        setRevisionNote('');
                        setRevisionType('');
                    }}
                >
                    <DialogHeader><DialogTitle>Create Shop Revision</DialogTitle></DialogHeader>
                    <div className="space-y-4 pt-2">
                        <p className="text-sm text-muted-foreground">
                            Enter a note describing the revision request.
                        </p>
                        <div className="space-y-2">
                            
                            <Label htmlFor="revision-note" className="text-xs uppercase tracking-wide text-muted-foreground">
                                Revision Type
                            </Label>
                            <Select value={revisionType} onValueChange={(value) => setRevisionType(value)}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select revision type" />
                                </SelectTrigger>
                                <SelectContent>
                                    {SHOP_REVISION_TYPE_OPTIONS.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Label htmlFor="revision-note" className="text-xs uppercase tracking-wide text-muted-foreground">
                                Revision Note
                            </Label>
                            <Textarea
                                id="revision-note"
                                value={revisionNote}
                                onChange={(e) => setRevisionNote(e.target.value)}
                                placeholder="Describe the issue or revision request..."
                                className="min-h-[100px]"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setShowRevisionDialog(false);
                                    setRevisionNote('');
                                    setRevisionType('');
                                }}
                                disabled={isCreatingRevision}
                            >
                                Cancel
                            </Button>
                            {canManagePlans &&
                                <Button
                                    onClick={handleCreateShopRevision}
                                    disabled={isCreatingRevision || !revisionNote.trim()}
                                >
                                    {isCreatingRevision ? 'Creating…' : 'Create Revision'}
                                </Button>
                            }
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {showShopUploadModal && selectedRevision && selectedRevision.id && (
                <UniversalUploadModal
                    open={showShopUploadModal}
                    onOpenChange={setShowShopUploadModal}
                    title="Upload Files to Shop Revision"
                    entityId={selectedRevision.id}
                    uploadMutation={uploadToShopRevision}
                    disabled={false}
                    stages={[{ value: 'shop revision', label: 'Shop Revision' }]}
                    fileTypes={[
                        { value: 'block_drawing', label: 'Block Drawing' },
                        { value: 'layout', label: 'Layout' },
                        { value: 'ss_layout', label: 'SS Layout' },
                        { value: 'shop_drawing', label: 'Shop Drawing' },
                        { value: 'photo_media', label: 'Photo Media' },
                    ]}
                    additionalParams={{
                        revision_id: selectedRevision.id,
                        operator_id: currentOperatorId,
                    }}
                    onUploadComplete={handleUploadComplete}
                />
            )}

            <CreatePlanSheet
                open={showCreatePlanModal}
                onOpenChange={setShowCreatePlanModal}
                prefillFabId={fabId}
                hideAddStageButton={true}
                onEventCreated={() => refetch()}
            />

            <Popup
                isOpen={deleteConfirmationOpen}
                onClose={handleDeleteCancel}
                title="Delete File"
                description={`Are you sure you want to delete "${fileToDelete?.name}"? This action cannot be undone.`}
                centered
                className="h-auto"
            >
                <div className="flex justify-end space-x-3 my-3">
                    <Button variant="outline" onClick={handleDeleteCancel} className="w-[200px]">
                        Cancel
                    </Button>
                    <Button
                        variant="destructive"
                        onClick={handleDeleteConfirm}
                        disabled={isDeleting}
                        className="w-[140px]"
                    >
                        {isDeleting ? 'Deleting…' : 'Delete'}
                    </Button>
                </div>
            </Popup>
        </div>
    );
};

export { FabDetailsPage };