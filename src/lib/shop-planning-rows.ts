import { safeFormatDate } from '@/lib/display-date';
import { firstCutPlan } from '@/pages/shop/components/firstCutPlan';

/**
 * Shop Planning rows and what each column writes to a CSV export.
 *
 * The table (pages/shop/components/table.tsx) builds its rows and its "Current page"
 * export from here, and the server's "All pages" export (GET /fabs?list=shop_planning)
 * has to match it cell for cell: shop-planning-rows.test.ts checks these functions
 * against a recorded server export, and the backend runs that same test against a
 * live export (tests/test_shop_planning_export_postgres.py).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ShopPlanRow {
    fab_id: string;
    fab_type: string;
    job_no: string;
    job_name: string;
    job_id?: number;
    acct_name?: string;
    input_area?: string;
    stone_type_name?: string;
    stone_color_name?: string;
    stone_thickness_value?: string;
    edge_name?: string;
    pieces: number;
    total_sq_ft: number;
    wl_ln_ft: number;
    sl_ln_ft: number;
    edging_ln_ft: number;
    cnc_ln_ft: number;
    milter_ln_ft: number;
    wj_miter_lnft: number;
    saw_miter_lnft: number;
    total_cut_ln_ft: number;
    percent_complete: number;
    plan_id: number;
    workstation_name: string;
    operator_name: string;
    estimated_hours: number;
    scheduled_start_date?: string;
    shop_est_completion_date?: string;
    estimated_completion_date?: string;
    needs_shop_est_date?: boolean;
    plan_notes: string | null;
    fab_notes?: any[];
    date_group: string;
    shop_office_date_scheduled?: string;
    _rawPlans: any[];
}

/** One row per FAB, as GET /fabs returns them for the shop stage. */
export function shopPlanRows(fabs: any[]): ShopPlanRow[] {
    const rows: ShopPlanRow[] = [];
    fabs.forEach((fab: any) => {
        const plans = fab.plans || [];
        // First CUT - SAW / CUT - WJ plan in sequence drives the row (shop cut date, workstation, operator).
        const cutPlan = firstCutPlan(plans);
        const cutPlans = cutPlan ? [cutPlan] : [];
        const baseRow = {
            fab_id: String(fab.id),
            fab_type: fab.fab_type || 'N/A',
            job_no: fab.job_details?.job_number || 'N/A',
            job_id: fab.job_details?.id || undefined,
            job_name: fab.job_details?.name || 'N/A',
            acct_name: fab.account_name || fab.acct_name || '',
            input_area: fab.input_area || '',
            stone_type_name: fab.stone_type_name || '',
            stone_color_name: fab.stone_color_name || '',
            stone_thickness_value: fab.stone_thickness_value || '',
            edge_name: fab.edge_name || '',
            pieces: fab.no_of_pieces || 0,
            total_sq_ft: fab.total_sqft || 0,
            wl_ln_ft: fab.wj_linft || 0,
            sl_ln_ft: fab.saw_cut_lnft || 0,
            edging_ln_ft: fab.edging_linft || 0,
            cnc_ln_ft: fab.cnc_linft || 0,
            milter_ln_ft: fab.miter_linft || 0,
            wj_miter_lnft: fab.wj_miter_lnft || 0,
            saw_miter_lnft: fab.saw_miter_lnft || 0,
            total_cut_ln_ft: fab.total_cut_lnft || 0,
            percent_complete: fab.percentage_completion || 0,
            needs_shop_est_date: !!fab.needs_shop_est_date,
            fab_notes: Array.isArray(fab.fab_notes)
                ? fab.fab_notes
                : Array.isArray(fab.notes)
                    ? fab.notes
                    : [],
            _rawPlans: plans,
        };

        if (cutPlans.length > 0) {
            cutPlans.forEach((plan: any) => {
                const scheduledDate = plan.scheduled_start_date || plan.scheduled_start || null;
                const isValidDate = scheduledDate && typeof scheduledDate === 'string' && scheduledDate.trim().length > 0;
                const dateGroup = isValidDate ? scheduledDate.split('T')[0] : 'unscheduled';
                rows.push({
                    ...baseRow,
                    plan_id: plan.id,
                    workstation_name: plan.workstation_name || '-',
                    operator_name: plan.operator_name || '-',
                    estimated_hours: plan.estimated_hours || 0,
                    scheduled_start_date: isValidDate ? scheduledDate : undefined,
                    plan_notes: plan.notes,
                    date_group: dateGroup,
                    shop_office_date_scheduled: fab.shop_date_schedule
                        ? safeFormatDate(fab.shop_date_schedule, 'MM/dd/yyyy')
                        : undefined,
                    shop_est_completion_date: fab.shop_est_completion_date
                        ? safeFormatDate(fab.shop_est_completion_date, 'MM/dd/yyyy')
                        : undefined,
                });
            });
        } else {
            rows.push({
                ...baseRow,
                plan_id: 0,
                workstation_name: '-',
                operator_name: '-',
                estimated_hours: 0,
                scheduled_start_date: undefined,
                plan_notes: null,
                date_group: 'unscheduled',
                shop_office_date_scheduled: fab.shop_date_schedule
                    ? safeFormatDate(fab.shop_date_schedule, 'MM/dd/yyyy')
                    : undefined,
                shop_est_completion_date: fab.shop_est_completion_date
                    ? safeFormatDate(fab.shop_est_completion_date, 'MM/dd/yyyy')
                    : undefined,
            });
        }
    });
    return rows;
}

const shopNotesOf = (row: ShopPlanRow): any[] =>
    Array.isArray(row.fab_notes) ? row.fab_notes.filter((n: any) => n.stage === 'shop') : [];

/** Column id -> [heading, what the cell reads as in a CSV export], in the table's column order. */
export const SHOP_PLANNING_COLUMNS = {
    shop_est_completion_date: ['Shop EST Completion Date', (row: ShopPlanRow) => row.shop_est_completion_date
        ? safeFormatDate(row.shop_est_completion_date, 'MM/dd/yyyy')
        : row.needs_shop_est_date ? 'Date needed' : '-'],
    shop_cut_date_scheduled: ['SHOP CUT DATE SCHEDULED', (row: ShopPlanRow) =>
        row.scheduled_start_date ? safeFormatDate(row.scheduled_start_date, 'MM/dd/yyyy') : '-'],
    shop_office_date_scheduled: ['OFFICE CUT DATE SCHEDULED', (row: ShopPlanRow) => row.shop_office_date_scheduled || '-'],
    fab_id: ['FAB ID', (row: ShopPlanRow) => row.fab_id],
    job_no: ['JOB NO', (row: ShopPlanRow) => row.job_no],
    fab_info: ['FAB INFO', (row: ShopPlanRow) => [
        row.acct_name,
        row.job_name,
        row.input_area,
        row.stone_type_name,
        row.stone_color_name,
        row.stone_thickness_value,
        row.edge_name,
    ].filter(Boolean).join(' - ')],
    total_sq_ft: ['TOTAL SQ FT', (row: ShopPlanRow) => row.total_sq_ft.toFixed(2)],
    wl_ln_ft: ['CUT WJ:LN FT', (row: ShopPlanRow) => row.wl_ln_ft.toFixed(2)],
    wj_miter_lnft: ['WJ MITER:LN FT', (row: ShopPlanRow) => row.wj_miter_lnft.toFixed(2)],
    sl_ln_ft: ['CUT SAW:LN FT', (row: ShopPlanRow) => row.sl_ln_ft.toFixed(2)],
    saw_miter_lnft: ['SAW MITER:LN FT', (row: ShopPlanRow) => row.saw_miter_lnft.toFixed(2)],
    edging_ln_ft: ['EDGING:LN FT', (row: ShopPlanRow) => row.edging_ln_ft.toFixed(2)],
    cnc_ln_ft: ['CNC:LN FT', (row: ShopPlanRow) => row.cnc_ln_ft.toFixed(2)],
    milter_ln_ft: ['MILTER:LN FT', (row: ShopPlanRow) => row.milter_ln_ft.toFixed(2)],
    total_cut_ln_ft: ['TOTAL CUT LN FT', (row: ShopPlanRow) => row.total_cut_ln_ft.toFixed(2)],
    percent_complete: ['% COMPLETE', (row: ShopPlanRow) => row.percent_complete.toFixed(2) + '%'],
    fab_type: ['FAB TYPE', (row: ShopPlanRow) => row.fab_type?.toUpperCase() || ''],
    pieces: ['NO. OF PIECES', (row: ShopPlanRow) => String(row.pieces)],
    shop_fab_notes: ['SHOP NOTES', (row: ShopPlanRow) => {
        const shopNotes = shopNotesOf(row);
        if (shopNotes.length === 0) return 'No notes';
        const latest = shopNotes[0];
        return `${latest.note} (by ${latest.created_by_name || 'Unknown'})`;
    }],
} satisfies Record<string, [string, (row: ShopPlanRow) => string]>;

export type ShopPlanningColumnId = keyof typeof SHOP_PLANNING_COLUMNS;

/** The heading of a Shop Planning column. */
export const shopPlanningHeading = (id: ShopPlanningColumnId): string => SHOP_PLANNING_COLUMNS[id][0];

/** The table's meta.format for a column: (value, row) => the CSV cell. */
export const shopPlanningFormat = (id: ShopPlanningColumnId) => (_value: unknown, row: ShopPlanRow): string =>
    SHOP_PLANNING_COLUMNS[id][1](row);
