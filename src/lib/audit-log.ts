// Audit Log page (SOW M4 T3): the query sent to GET /audit-trails, and the
// plain-English names shown for actions, areas, fields and values.
import { format } from 'date-fns';

export interface AuditChange {
  field: string;
  old: unknown;
  new: unknown;
}

/** What the Audit Log filter bar holds. Empty string / 'all' means "no filter". */
export interface AuditLogFilters {
  search: string;
  userId: string;
  department: string;
  operation: string;
  table: string;
  recordId: string;
  fabId: string;
  from?: Date;
  to?: Date;
  /** Also list the raw request log ("PATCH /api/v1/fabs/12/hold -> 200"). */
  includeRequests: boolean;
}

export const EMPTY_AUDIT_FILTERS: AuditLogFilters = {
  search: '',
  userId: 'all',
  department: 'all',
  operation: 'all',
  table: 'all',
  recordId: '',
  fabId: '',
  from: undefined,
  to: undefined,
  includeRequests: false,
};

export interface AuditSort {
  /** Column id of the grid. */
  id: string;
  desc: boolean;
}

/** Grid column id -> the API's sort_by name. Columns not listed can't be sorted. */
export const AUDIT_SORT_KEYS: Record<string, string> = {
  timestamp: 'created_at',
  user: 'user',
  department: 'department',
  operation: 'operation',
  table: 'table',
  record_id: 'record_id',
  summary: 'message',
};

const positiveInt = (value: string): number | undefined => {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return parsed > 0 ? parsed : undefined;
};

const chosen = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed && trimmed !== 'all' ? trimmed : undefined;
};

/** The filter and sort part of the query (no paging): shared by the list and the CSV export. */
export function auditFilterParams(filters: AuditLogFilters, sort?: AuditSort | null): Record<string, string> {
  const params: Record<string, string> = {};
  const search = filters.search.trim();
  if (search) params.search = search;
  const userId = positiveInt(chosen(filters.userId) ?? '');
  if (userId) params.user_id = String(userId);
  const department = chosen(filters.department);
  if (department) params.department = department;
  const operation = chosen(filters.operation);
  if (operation) params.operations = operation;
  const table = chosen(filters.table);
  if (table) params.table = table;
  const recordId = positiveInt(filters.recordId);
  if (recordId) params.record_id = String(recordId);
  const fabId = positiveInt(filters.fabId);
  if (fabId) params.fab_id = String(fabId);
  // Whole days: the API reads a date-only end date as "through the end of that day".
  const from = filters.from ?? filters.to;
  const to = filters.to ?? filters.from;
  if (from && to) {
    params.start_date = format(from, 'yyyy-MM-dd');
    params.end_date = format(to, 'yyyy-MM-dd');
  }
  if (!filters.includeRequests) params.entry_type = 'change';

  const sortBy = sort ? AUDIT_SORT_KEYS[sort.id] : undefined;
  if (sortBy) {
    params.sort_by = sortBy;
    params.sort_dir = sort!.desc ? 'desc' : 'asc';
  }
  return params;
}

/** Query for one page of the list. */
export function auditListParams(
  filters: AuditLogFilters,
  sort: AuditSort | null | undefined,
  page: number,
  pageSize: number,
): Record<string, string> {
  return { ...auditFilterParams(filters, sort), page: String(Math.max(1, page)), page_size: String(pageSize) };
}

/** URL that downloads every row matching the filters (not just the page on screen) as CSV. */
export function auditCsvUrl(baseUrl: string, filters: AuditLogFilters, sort?: AuditSort | null): string {
  const query = new URLSearchParams({ ...auditFilterParams(filters, sort), format: 'csv' });
  return `${baseUrl.replace(/\/+$/, '')}/api/v1/audit-trails?${query.toString()}`;
}

/** How many filters are narrowing the list (for the "Clear filters" button). */
export function activeAuditFilterCount(filters: AuditLogFilters): number {
  const params = auditFilterParams({ ...filters, includeRequests: true });
  const count = Object.keys(params).filter((key) => key !== 'end_date').length;
  return count + (filters.includeRequests ? 1 : 0);
}

// ── Names ────────────────────────────────────────────────────────────────────

const WORD_FIXES: Record<string, string> = {
  fab: 'FAB',
  id: 'ID',
  sqft: 'sq ft',
  sct: 'SCT',
  cnc: 'CNC',
  wj: 'WJ',
  gp: 'GP',
  linft: 'lin ft',
  lnft: 'lin ft',
  slabsmith: 'SlabSmith',
  ag: 'AG',
};

/** "shop_date_schedule" -> "Shop date schedule". */
export function humanize(value: string): string {
  const words = value
    .replace(/[_\-.]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => WORD_FIXES[word.toLowerCase()] ?? word.toLowerCase());
  if (!words.length) return '';
  const text = words.join(' ').replace(/slab smith/gi, 'SlabSmith');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const OPERATION_LABELS: Record<string, string> = {
  fab_create: 'FAB created',
  fab_update: 'FAB edited',
  fab_stage_change: 'Stage changed',
  fab_hold: 'Put on hold',
  fab_release: 'Released from hold',
  fab_delete: 'FAB deleted',
  fab_archive: 'FAB archived',
  fab_restore: 'FAB restored',
  fab_cost_of_stone: 'Cost of stone entered',
  shop_est_completion_cleared: 'Shop est. completion date cleared',
  templating_schedule: 'Templating scheduled',
  templating_reschedule: 'Templating scheduled again',
  templating_unschedule: 'Templating unscheduled',
  templating_update: 'Templating changed',
  templating_complete: 'Templating completed',
  templating_received: 'Template received',
  templating_review: 'Template review updated',
  templating_review_complete: 'Template review completed',
  templating_review_checklist: 'Templating checklist changed',
  templating_work_update: 'Templating work updated',
  install_schedule: 'Install scheduled',
  install_schedule_update: 'Install schedule changed',
  install_schedule_unmark: 'Install scheduling unmarked',
  install_completion_create: 'Install record created',
  install_completion_update: 'Install record changed',
  install_completion_unmark: 'Install completion unmarked',
  install_complete: 'Install completed',
  shop_plan_create: 'Shop plan added',
  shop_plan_update: 'Shop plan changed',
  shop_plan_delete: 'Shop plan removed',
  shop_plan_reschedule: 'Shop plan rescheduled',
  shop_plan_unschedule: 'Shop plan unscheduled',
  shop_date_schedule: 'Shop date scheduled',
  cut_list_update: 'Cut list updated',
  final_programming_complete: 'Final programming completed',
  cost_of_stone_create: 'Cost of stone entered',
  cost_of_stone_update: 'Cost of stone changed',
  revision_create: 'Revision requested',
  revision_update: 'Revision changed',
  revision_complete: 'Revision completed',
  shop_revision_create: 'Shop revision requested',
  shop_revision_complete: 'Shop revision completed',
  job_invoice_flag: 'Need To Invoice changed',
  job_mark_invoiced: 'Job marked as invoiced',
  create: 'Created',
  update: 'Edited',
  delete: 'Deleted',
  timer_action: 'Timer action',
  login_success: 'Signed in',
  login_failed: 'Sign-in failed',
  logout: 'Signed out',
};

const REQUEST_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE', 'GET']);

/** The action as staff would say it: "fab_hold" -> "Put on hold". */
export function operationLabel(operation: string | null | undefined, entryType?: string | null): string {
  if (!operation) return '—';
  if (entryType === 'request' && REQUEST_METHODS.has(operation.toUpperCase())) {
    return `Request (${operation.toUpperCase()})`;
  }
  return OPERATION_LABELS[operation.toLowerCase()] ?? humanize(operation);
}

const TABLE_LABELS: Record<string, string> = {
  fabs: 'FAB',
  fab: 'FAB',
  business_jobs: 'Job',
  jobs: 'Job',
  job: 'Job',
  templatings: 'Templating',
  install_schedulings: 'Install scheduling',
  install_completions: 'Install completion',
  shop_cut_plans: 'Shop plan',
  cost_of_stones: 'Cost of stone',
  revisions: 'Revision',
  shop_revisions: 'Shop revision',
  users: 'Employee',
  employees: 'Employee',
  roles: 'Role',
  departments: 'Department',
  department: 'Department',
  auth: 'Sign-in',
};

/** The area a change belongs to: "shop_cut_plans" -> "Shop plan". */
export function tableLabel(table: string | null | undefined): string {
  if (!table) return '—';
  return TABLE_LABELS[table.toLowerCase()] ?? humanize(table);
}

const FIELD_LABELS: Record<string, string> = {
  status_id: 'Status',
  current_stage: 'Stage',
  next_stage: 'Next stage',
  total_sqft: 'Total sq ft',
  redo_total_sqft: 'Redo total sq ft',
  cost_per_sqft: 'Cost per sq ft',
  cost_of_stone: 'Cost of stone',
  gp: 'Gross profit',
  no_of_pieces: 'No. of pieces',
  input_area: 'Area',
  sales_person_id: 'Sales person',
  stone_type_id: 'Stone type',
  stone_color_id: 'Stone color',
  stone_thickness_id: 'Stone thickness',
  edge_id: 'Edge',
  drafter_id: 'Drafter',
  technician_id: 'Technician',
  installer_id: 'Installer',
  user_id: 'Operator',
  workstation_id: 'Workstation',
  planning_section_id: 'Shop activity',
  shop_date_schedule: 'Shop date',
  installation_date: 'Install date',
  shop_est_completion_date: 'Shop est. completion date',
  scheduled_start_date: 'Scheduled start',
  scheduled_end_date: 'Scheduled end',
  schedule_start_date: 'Scheduled start',
  schedule_due_date: 'Due date',
  scheduled_install_date: 'Scheduled install date',
  is_templating_schedule: 'Templating scheduled',
  is_completed: 'Completed',
  is_confirmed: 'Confirmed',
  wj_linft: 'Waterjet lin ft',
  edging_linft: 'Edging lin ft',
  cnc_linft: 'CNC lin ft',
  miter_linft: 'Miter lin ft',
  saw_miter_lnft: 'Saw miter lin ft',
  wj_miter_lnft: 'Waterjet miter lin ft',
  saw_cut_lnft: 'Saw cut lin ft',
  need_to_invoice: 'Need To Invoice',
  invoice_note: 'Invoice note',
  invoiced_at: 'Invoiced on',
  project_value: 'Project value',
  fp_not_needed: 'Final programming not needed',
  slab_smith_used: 'SlabSmith used',
  slab_smith_ag_needed: 'SlabSmith AG needed',
  slab_smith_cust_needed: 'SlabSmith customer needed',
  sct_needed: 'SCT needed',
  revision_note: 'Revision note',
  revision_notes: 'Revision notes',
  revision_reason: 'Revision reason',
  revision_completed: 'Revision completed',
};

/** A column name as staff would say it: "total_sqft" -> "Total sq ft". */
export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? humanize(field);
}

const STAGE_NAMES: Record<string, string> = {
  templating: 'Templating',
  pre_draft_review: 'Pre-Draft Review',
  drafting: 'Drafting',
  sales_ct: 'SCT',
  slab_smith_request: 'SlabSmith',
  slabsmith: 'SlabSmith',
  final_programming: 'Final Programming',
  cut_list: 'Cut List',
  cnc: 'CNC Programming',
  shop: 'Shop',
  revision: 'Revision',
  resurface_scheduling: 'Resurfacing',
  cost_of_stones: 'Cost of Stone',
  install_scheduling: 'Install To Schedule',
  install_completion: 'Install Scheduled',
};

const FAB_TABLES = new Set(['fab', 'fabs']);
const STAGE_FIELDS = new Set(['current_stage', 'next_stage', 'stage']);
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A value in the before/after table, readable: empty -> "—", true -> "Yes", dates formatted, stages named. */
export function formatAuditValue(value: unknown, field?: string): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (field && STAGE_FIELDS.has(field)) return STAGE_NAMES[value] ?? humanize(value);
    if (ISO_DATE_TIME.test(value)) {
      const date = new Date(value.replace(' ', 'T'));
      if (!isNaN(date.getTime())) {
        const midnight = date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0;
        return format(date, midnight ? 'd MMM yyyy' : 'd MMM yyyy, h:mm a');
      }
    }
    if (ISO_DATE.test(value)) {
      const [year, month, day] = value.split('-').map(Number);
      return format(new Date(year, month - 1, day), 'd MMM yyyy');
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.length ? value.map((item) => formatAuditValue(item)).join(', ') : '—';
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export interface AuditDiffRow {
  field: string;
  label: string;
  before: string;
  after: string;
}

/** A FAB's status is saved as 1 or 0. Staff know it as Active or On hold. */
function formatDiffValue(value: unknown, field: string, table?: string | null): string {
  if ((field === 'status_id' || field === 'status') && table && FAB_TABLES.has(table.toLowerCase())) {
    if (value === 1 || value === '1') return 'Active';
    if (value === 0 || value === '0') return 'On hold';
  }
  return formatAuditValue(value, field);
}

/** Rows of the before/after table for one audit entry. Pass the entry's table so FAB values read as staff know them. */
export function auditDiffRows(changes: AuditChange[] | null | undefined, table?: string | null): AuditDiffRow[] {
  return (changes ?? []).map((change) => ({
    field: change.field,
    label: fieldLabel(change.field),
    before: formatDiffValue(change.old, change.field, table),
    after: formatDiffValue(change.new, change.field, table),
  }));
}

/** "20 Dec 2026, 2:05:09 PM" for a server timestamp, or "—". */
export function formatAuditTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return isNaN(date.getTime()) ? '—' : format(date, 'd MMM yyyy, h:mm:ss a');
}

/** Extra facts saved with an entry (a reason, the stage the FAB was in) as label/value pairs. */
export function auditContextRows(context: Record<string, unknown> | null | undefined): { label: string; value: string }[] {
  return Object.entries(context ?? {})
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => ({ label: fieldLabel(key), value: formatAuditValue(value, key) }));
}
