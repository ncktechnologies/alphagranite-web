import { safeFormatDate } from '@/lib/display-date';

/**
 * Resurfacing Status rows. The server's "All pages" export builds the same rows
 * (resurfacing_status_lines in the API's fab_list_export.py); keep the two in step.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ResurfacingRow {
    fab_id: string;
    fab_type: string;
    job_no: string;
    job_name: string;
    job_id?: number;
    // Fields for structured fab info
    acct_name?: string;
    stone_type_name?: string;
    stone_color_name?: string;
    stone_thickness?: string;
    edge_name?: string;
    input_area?: string;
    pieces: number;
    total_sq_ft: number;
    plan_id: number;
    scheduled_start_date?: string;
    shop_est_completion_date?: string;
    shop_office_date_scheduled?: string;
    fab_notes?: any[];
}

const RESURFACING_SECTION_ID = 5;

const shortDate = (value: string | null | undefined) => (value ? safeFormatDate(value, 'MM/dd/yyyy') : undefined);

/**
 * One row per resurfacing plan, or the FAB once when it has none. With a date filter the
 * server sends the FABs with a plan in the range, and only those plans get a row.
 */
export function resurfacingRows(fabs: any[], range: { start?: string; end?: string } = {}): ResurfacingRow[] {
    const inRange = (plan: any) => {
        if (!range.start && !range.end) return true;
        const day = plan.scheduled_start_date ? safeFormatDate(plan.scheduled_start_date, 'yyyy-MM-dd') : null;
        return !!day && (!range.start || day >= range.start) && (!range.end || day <= range.end);
    };

    return fabs.flatMap((fab) => {
        const base: ResurfacingRow = {
            fab_id: String(fab.id),
            fab_type: fab.fab_type || 'N/A',
            job_no: fab.job_number || 'N/A',
            job_name: fab.job_name || 'N/A',
            job_id: fab.job_id,
            acct_name: fab.account_name || '',
            stone_type_name: fab.stone_type_name || '',
            stone_color_name: fab.stone_color_name || '',
            stone_thickness: fab.stone_thickness_value || '',
            edge_name: fab.edge_name || '',
            input_area: fab.input_area || '',
            pieces: fab.no_of_pieces || 0,
            total_sq_ft: fab.total_sqft || 0,
            plan_id: 0,
            fab_notes: Array.isArray(fab.fab_notes) ? fab.fab_notes : [],
            shop_office_date_scheduled: shortDate(fab.shop_date_schedule),
            shop_est_completion_date: shortDate(fab.shop_est_completion_date),
        };
        const plans = (fab.plans || []).filter((plan: any) => plan.planning_section_id === RESURFACING_SECTION_ID);
        if (plans.length === 0) return [base];
        return plans.filter(inRange).map((plan: any) => ({
            ...base,
            plan_id: plan.id,
            scheduled_start_date: plan.scheduled_start_date || undefined,
        }));
    });
}
