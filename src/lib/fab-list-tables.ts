import { FAB_SORT_KEYS, VIEW_ALL_FABS_SORT_KEYS } from './fab-list-sort';
import type { SortKeys } from './table-export';

/**
 * The FAB tables that sort and export over the whole list (SOW M1 T1-T3), in one place:
 * which columns each shows, which of them the server can sort, and the name the server
 * exports the table under (GET /fabs?list=...). A widget with its own endpoint names it
 * in `path`; that endpoint has one column set, so `list` only picks it in the tests.
 *
 * The pages read their columns from here, and server-export-columns.test.ts checks every
 * column listed here against the server's column set for that list, so a column added to
 * a table without teaching the server about it fails a test instead of silently dropping
 * out of the "All pages" file.
 */
export interface FabListTable {
  /** The server's name for this table's export column set. */
  list: string;
  /** Column ids the table shows (the table's visibleColumns). ON HOLD is always shown as well. */
  columns: string[];
  /** Column id -> the name GET /fabs sorts it by. Other columns have their sort control off. */
  sortKeys: SortKeys;
  /** The list endpoint when it is not GET /fabs. */
  path?: string;
}

export const FAB_LIST_TABLES = {
  viewAllFabs: {
    list: 'view_all_fabs',
    columns: ['date', 'fab_type', 'fab_id', 'job_no', 'fab_info', 'no_of_pieces', 'total_sq_ft', 'slabsmith_used', 'percent_complete', 'sct_completed', 'sales_person_name', 'current_stage'],
    sortKeys: VIEW_ALL_FABS_SORT_KEYS,
  },
  preDraft: {
    list: 'pre_draft',
    columns: ['template_needed', 'template_received', 'fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'pre_draft_notes', 'review_completed'],
    sortKeys: FAB_SORT_KEYS,
  },
  resurfacing: {
    list: 'resurfacing',
    columns: ['fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'resurfacing_notes'],
    sortKeys: FAB_SORT_KEYS,
  },
  drafting: {
    list: 'drafting',
    columns: ['date', 'fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'revenue', 'drafting_notes', 'draft_completed', 'drafter'],
    // Drafting shows the job's project value under REVENUE.
    sortKeys: { ...FAB_SORT_KEYS, revenue: 'job_project_value' },
  },
  revisions: {
    list: 'revisions',
    columns: ['date', 'fab_type', 'fab_id', 'job_no', 'fab_info', 'revision_reason', 'total_sq_ft', 'draft_notes', 'sales_person_name', 'revisor', 'revision_type', 'revision_notes', 'revision_note', 'timer_status'],
    sortKeys: FAB_SORT_KEYS,
  },
  sct: {
    list: 'sct',
    columns: ['date', 'fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'slabsmith_used', 'slabsmith_status', 'sct_notes', 'revenue', 'sales_person_name', 'draft_revision_notes', 'revised'],
    sortKeys: { ...FAB_SORT_KEYS, revenue: 'revenue' },
  },
  templating: {
    list: 'templating',
    columns: ['fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'templating_notes', 'templater'],
    sortKeys: FAB_SORT_KEYS,
  },
  installScheduled: {
    list: 'install_scheduled',
    columns: ['fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'revenue', 'gp', 'est_completion_date', 'percent_complete', 'install_scheduling_notes', 'install_completion_notes', 'installer', 'extra_crew', 'install_date', 'install_confirmed', 'install_completed', 'shop_status'],
    sortKeys: { ...FAB_SORT_KEYS, revenue: 'revenue', install_date: 'install_date' },
  },
  cutList: {
    list: 'cut_list',
    // The Cut List shows every column its table defines.
    columns: ['fab_type', 'fab_id', 'job_name', 'job_no', 'fab_info', 'fp_completed', 'shop_ready', 'no_of_pcs', 'total_sq_ft', 'wl_ln_ft', 'wj_miter_lnft', 'edging_ln_ft', 'cnc_ln_ft', 'milter_ln_ft', 'saw_cut_lnft', 'saw_miter_lnft', 'cost_of_stone', 'revenue', 'gp', 'sales_person', 'fab_notes'],
    sortKeys: {
      fab_type: 'fab_type',
      fab_id: 'fab_id',
      job_name: 'job_name',
      job_no: 'job_no',
      fp_completed: 'final_programming_completed_date',
      no_of_pcs: 'no_of_pieces',
      total_sq_ft: 'total_sq_ft',
      wl_ln_ft: 'wj_linft',
      wj_miter_lnft: 'wj_miter_lnft',
      edging_ln_ft: 'edging_linft',
      cnc_ln_ft: 'cnc_linft',
      milter_ln_ft: 'miter_linft',
      saw_cut_lnft: 'saw_cut_lnft',
      saw_miter_lnft: 'saw_miter_lnft',
      cost_of_stone: 'cost_of_stone',
      revenue: 'revenue',
      gp: 'gp',
      sales_person: 'sales_person_name',
    },
  },
  shopPlanning: {
    list: 'shop_planning',
    // Shop Planning shows every column its table defines (headings and formats: lib/shop-planning-rows).
    columns: ['shop_est_completion_date', 'shop_cut_date_scheduled', 'shop_office_date_scheduled', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'wl_ln_ft', 'wj_miter_lnft', 'sl_ln_ft', 'saw_miter_lnft', 'edging_ln_ft', 'cnc_ln_ft', 'milter_ln_ft', 'total_cut_ln_ft', 'percent_complete', 'fab_type', 'pieces', 'shop_fab_notes'],
    sortKeys: {
      shop_est_completion_date: 'shop_est_completion_date',
      shop_cut_date_scheduled: 'shop_cut_date',
      shop_office_date_scheduled: 'shop_date_schedule',
      fab_id: 'fab_id',
      job_no: 'job_no',
      total_sq_ft: 'total_sq_ft',
      wl_ln_ft: 'wj_linft',
      wj_miter_lnft: 'wj_miter_lnft',
      sl_ln_ft: 'saw_cut_lnft',
      saw_miter_lnft: 'saw_miter_lnft',
      edging_ln_ft: 'edging_linft',
      cnc_ln_ft: 'cnc_linft',
      milter_ln_ft: 'miter_linft',
      total_cut_ln_ft: 'total_cut_lnft',
      fab_type: 'fab_type',
      pieces: 'pieces',
    },
  },
  shopStatus: {
    list: 'shop_status',
    // Shop Status shows every column its table defines. Each FAB is followed by its shop plans.
    columns: ['estimated_completion_date', 'cut_date_scheduled', 'install_date', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'cut', 'wj', 'edging', 'miter', 'cnc', 'handwork', 'percent_complete', 'fab_type', 'pieces'],
    // Days stay together: these sort within each day, and the completion date sets the direction of the days.
    sortKeys: {
      estimated_completion_date: 'shop_est_completion_date',
      cut_date_scheduled: 'shop_date_schedule',
      install_date: 'install_date',
      fab_id: 'fab_id',
      job_no: 'job_no',
      total_sq_ft: 'total_sq_ft',
      fab_type: 'fab_type',
      pieces: 'pieces',
    },
  },
  shopResurfacing: {
    list: 'resurfacing_status',
    path: '/resurface-schedule',
    // The shop's Resurfacing Status shows every column its table defines.
    columns: ['shop_est_completion_date', 'shop_cut_date_scheduled', 'shop_office_date_scheduled', 'fab_type', 'fab_id', 'job_no', 'fab_info', 'pieces', 'total_sq_ft', 'resurfacing_notes', 'shop_fab_notes'],
    sortKeys: {
      shop_est_completion_date: 'shop_est_date',
      shop_cut_date_scheduled: 'plan_date',
      shop_office_date_scheduled: 'shop_date_schedule',
      fab_type: 'fab_type',
      fab_id: 'fab_id',
      job_no: 'job_no',
      pieces: 'pieces',
      total_sq_ft: 'total_sq_ft',
    },
  },
  cnc: {
    list: 'cnc',
    path: '/fabs/cnc-widget',
    columns: ['date', 'fab_type', 'fab_id', 'job_no', 'fab_info', 'cnc_notes', 'cnc_operator', 'timer_status', 'cnc_ln_ft'],
    sortKeys: { ...FAB_SORT_KEYS, cnc_ln_ft: 'cnc_linft' },
  },
  slabSmith: {
    list: 'slabsmith',
    path: '/stages/slabsmith/pending',
    columns: ['date', 'fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'slabsmith_completed', 'slabsmith_notes', 'slabsmith_operator', 'timer_status', 'slabsmith_clock_complete'],
    sortKeys: FAB_SORT_KEYS,
  },
  installToSchedule: {
    list: 'install_to_schedule',
    path: '/fabs/shop-est-completion',
    columns: ['fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'revenue', 'gp', 'est_completion_date', 'percent_complete', 'install_scheduling_notes', 'shop_status', 'shop_est_completion_date'],
    // Est Shop Date is not sortable: a FAB without a shop date shows the date its plans end,
    // which the server cannot order by. With no sort the list is already in shop-date order.
    sortKeys: { ...FAB_SORT_KEYS, revenue: 'revenue', gp: 'gp' },
  },
  costOfStone: {
    list: 'cost_of_stone',
    path: '/fabs/cost-of-stone',
    columns: ['fab_type', 'fab_id', 'job_no', 'fab_info', 'total_sq_ft', 'revenue', 'stone_cost'],
    // ON HOLD and Cost Of Stone read the same on every row of this queue, so they are not sortable.
    sortKeys: { fab_type: 'fab_type', fab_id: 'fab_id', job_no: 'job_no', total_sq_ft: 'total_sq_ft', revenue: 'revenue' },
  },
} satisfies Record<string, FabListTable>;

/** "Export CSV > All pages" for a FAB table: the list's own request plus which table is exporting. */
export function fabListExport(table: FabListTable, requestParams: Record<string, unknown>) {
  if (table.path) return { path: table.path, params: requestParams };
  return { path: '/fabs', params: requestParams, extra: { list: table.list } };
}
