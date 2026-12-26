import { firstCutPlan } from '@/pages/shop/components/firstCutPlan';
import type { PlanTimer } from '@/pages/shop/components/planTimer';
import { safeFormatDate } from '@/lib/display-date';

/**
 * Shop Status rows: a FAB with its shop plans under it, and the month and day headings
 * they sit below. The server sends the FABs with each day's together (GET /fabs
 * group_by=shop_est_completion_date), so the groups follow the order of the list.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ShopStatusPlan {
    plan_id: number;
    planning_section_id: number;
    plan_name: string;
    workstation_name: string;
    operator_name: string;
    estimated_hours: number;
    scheduled_start_date: string;
    work_percentage: number;
    notes: string | null;
    operator_id?: number;
    workstation_id?: number;
    timer?: PlanTimer | null;
}

export interface StageProgress {
    completed: number;
    percent: number;
    total: number;
    unit: string;
}

export interface ShopStatusFab {
    fab_id: string;
    fab_type: string;
    job_no: string;
    job_id?: number;
    job_name: string;
    acct_name?: string;
    input_area?: string;
    stone_type_name?: string;
    stone_color_name?: string;
    stone_thickness_value?: string;
    edge_name?: string;
    pieces: number;
    total_sq_ft: number;
    wj_total: number;
    edging_total: number;
    miter_total: number;
    cnc_total: number;
    cut_progress: StageProgress;
    wj_progress: StageProgress;
    edging_progress: StageProgress;
    miter_progress: StageProgress;
    cnc_progress: StageProgress;
    touchup_progress: StageProgress;
    shop_est_completion_date?: string;
    cut_date_scheduled?: string;
    install_date?: string;
    percent_complete: number;
    notes?: string | null;
    has_pending_shop_revision?: boolean;
    needs_shop_est_date?: boolean;
    plans: ShopStatusPlan[];
    date_group: string;
    month_group: string;
    shop_date_schedule?: string;
}

export interface ShopStatusFabRow {
    type: 'fab';
    data: ShopStatusFab;
    subRows: ShopStatusRow[];
}

export type ShopStatusRow = ShopStatusFabRow | {
    type: 'plan';
    fab_id: string;
    plan: ShopStatusPlan;
    stage_total: number;
    stage_unit: string;
    stage_percent: number;
    date_group: string;
    subRows: ShopStatusRow[];
};

export interface GroupTotals {
    pieces: number;
    sqft: number;
    wj: number;
    edging: number;
    miter: number;
    cnc: number;
}

export interface DayGroup {
    dayKey: string;
    dayDisplay: string;
    parents: ShopStatusFabRow[];
    totals: GroupTotals;
}

export interface MonthGroup {
    monthKey: string;
    monthDisplay: string;
    days: DayGroup[];
    totals: GroupTotals;
}

export const UNSCHEDULED = 'unscheduled';

// Mapping of planning_section_id to stage details
const STAGES = [
    { id: 7, name: 'cut', unit: 'SF' },
    { id: 8, name: 'wj', unit: 'LF' },
    { id: 9, name: 'edging', unit: 'LF' },
    { id: 2, name: 'miter', unit: 'LF' },
    { id: 1, name: 'cnc', unit: 'LF' },
    { id: 6, name: 'handwork', unit: 'SF' },
];

const stageInfo = (id: number) => STAGES.find((stage) => stage.id === id) ?? null;

const totalForStage = (fab: any, sectionId: number): number => {
    switch (sectionId) {
        case 7: return fab.total_sqft || 0;
        case 8: return fab.wj_linft || 0;
        case 9: return fab.edging_linft || 0;
        case 2: return fab.miter_linft || 0;
        case 1: return fab.cnc_linft || 0;
        case 6: return fab.total_sqft || 0;
        default: return 0;
    }
};

/** One row per FAB, in the list's order, each with a row per shop plan. */
export function shopStatusRows(fabs: any[]): ShopStatusFabRow[] {
    return fabs.map((fab: any): ShopStatusFabRow => {
        const rawDate = fab.shop_est_completion_date;
        const dayKey = rawDate ? safeFormatDate(rawDate, 'yyyy-MM-dd') : UNSCHEDULED;
        const monthKey = rawDate ? safeFormatDate(rawDate, 'yyyy-MM') : UNSCHEDULED;

        const progress = (sectionId: number): StageProgress => {
            const total = totalForStage(fab, sectionId);
            const plan = (fab.plans || []).find((p: any) => p.planning_section_id === sectionId);
            const percent = plan?.work_percentage || 0;
            return { completed: total * (percent / 100), percent, total, unit: stageInfo(sectionId)?.unit || 'SF' };
        };

        const data: ShopStatusFab = {
            fab_id: String(fab.id),
            fab_type: fab.fab_type || 'N/A',
            job_no: fab.job_details?.job_number || 'N/A',
            job_id: fab.job_details?.id || undefined,
            job_name: fab.job_details?.name || 'N/A',
            acct_name: fab.account_name,
            input_area: fab.input_area,
            stone_type_name: fab.stone_type_name,
            stone_color_name: fab.stone_color_name,
            stone_thickness_value: fab.stone_thickness_value,
            edge_name: fab.edge_name,
            pieces: fab.no_of_pieces || 0,
            total_sq_ft: fab.total_sqft || 0,
            wj_total: fab.wj_linft || 0,
            edging_total: fab.edging_linft || 0,
            miter_total: fab.miter_linft || 0,
            cnc_total: fab.cnc_linft || 0,
            cut_progress: progress(7),
            wj_progress: progress(8),
            edging_progress: progress(9),
            miter_progress: progress(2),
            cnc_progress: progress(1),
            touchup_progress: progress(6),
            shop_est_completion_date: fab.shop_est_completion_date,
            cut_date_scheduled: firstCutPlan<any>(fab.plans || [])?.scheduled_start_date ?? undefined,
            install_date: fab.install_details?.scheduled_install_date || undefined,
            percent_complete: fab.percentage_completion || 0,
            notes: fab.notes ? (Array.isArray(fab.notes) ? fab.notes.join(', ') : fab.notes) : null,
            has_pending_shop_revision: !!fab.has_pending_shop_revision,
            needs_shop_est_date: !!fab.needs_shop_est_date,
            plans: fab.plans || [],
            date_group: dayKey,
            month_group: monthKey,
            shop_date_schedule: fab.shop_date_schedule,
        };

        const subRows = (fab.plans || []).map((plan: any): ShopStatusRow => {
            const info = stageInfo(plan.planning_section_id);
            return {
                type: 'plan',
                fab_id: String(fab.id),
                plan: {
                    plan_id: plan.id,
                    planning_section_id: plan.planning_section_id,
                    plan_name: plan.plan_name || info?.name.toUpperCase() || 'PLAN',
                    workstation_name: plan.workstation_name || '-',
                    operator_name: plan.operator_name || '-',
                    estimated_hours: plan.estimated_hours || 0,
                    scheduled_start_date: plan.scheduled_start_date,
                    work_percentage: plan.work_percentage || 0,
                    notes: plan.notes,
                    operator_id: plan.operator_id,
                    workstation_id: plan.workstation_id,
                    timer: plan.timer,
                },
                stage_total: totalForStage(fab, plan.planning_section_id),
                stage_unit: info?.unit || 'SF',
                stage_percent: plan.work_percentage || 0,
                date_group: dayKey,
                subRows: [],
            };
        });

        return { type: 'fab', data, subRows };
    });
}

const totalsOf = (rows: ShopStatusFabRow[]): GroupTotals =>
    rows.reduce((acc, { data }) => ({
        pieces: acc.pieces + data.pieces,
        sqft: acc.sqft + data.total_sq_ft,
        wj: acc.wj + data.wj_total,
        edging: acc.edging + data.edging_total,
        miter: acc.miter + data.miter_total,
        cnc: acc.cnc + data.cnc_total,
    }), { pieces: 0, sqft: 0, wj: 0, edging: 0, miter: 0, cnc: 0 });

/** The rows under month and day headings, in the order of the list. Totals cover the rows given. */
export function shopStatusGroups(rows: ShopStatusFabRow[]): MonthGroup[] {
    const months = new Map<string, Map<string, ShopStatusFabRow[]>>();
    rows.forEach((row) => {
        const { month_group: month, date_group: day } = row.data;
        if (!months.has(month)) months.set(month, new Map());
        const days = months.get(month)!;
        days.set(day, [...(days.get(day) ?? []), row]);
    });
    return Array.from(months, ([monthKey, days]) => ({
        monthKey,
        monthDisplay: monthKey === UNSCHEDULED
            ? 'UNSCHEDULED'
            : safeFormatDate(`${monthKey}-01`, 'MMMM yyyy').toUpperCase(),
        days: Array.from(days, ([dayKey, parents]) => ({
            dayKey,
            dayDisplay: dayKey === UNSCHEDULED ? '' : safeFormatDate(dayKey, 'EEE MM/dd/yyyy'),
            parents,
            totals: totalsOf(parents),
        })),
        totals: totalsOf(Array.from(days.values()).flat()),
    }));
}
