// The "All FAB information" tab of a FAB's details page: every field of the FAB,
// read-only, grouped the way the FAB form groups them, followed by what later
// stages added (pieces and linear feet, dates, stage progress, people, notes, files).
import { format, parseISO } from 'date-fns';
import { migratedNoteFields } from '@/lib/migrated-notes';
import { formatCurrency } from '@/lib/report-format';

/** The FAB details payload (GET /fabs/{id}); only the keys this view reads are named. */
export type FabRecord = Record<string, unknown>;

export interface FabInfoField {
  key: string;
  label: string;
  /** Text to show; EMPTY_VALUE when nothing was entered. */
  value: string;
  /** A money figure this viewer may not see: the value is replaced by a notice. */
  restricted?: boolean;
}

export interface FabInfoSection {
  key: string;
  title: string;
  description?: string;
  fields: FabInfoField[];
}

/** What the viewer may see of the money on a FAB (they see the same figures elsewhere today). */
export interface FabInfoAccess {
  /** Revenue and GP: columns of View All Fabs. */
  canSeeRevenue: boolean;
  /** Cost of stone and the AG REDO cost per sq ft: the FAB form and the Cost of Stone page. */
  canSeeCost: boolean;
}

export interface FabInfoOptions extends FabInfoAccess {
  /** Display name of a stage key ("sales_ct" -> "SCT"); defaults to a plain title-case. */
  stageName?: (stage: string) => string;
}

export const EMPTY_VALUE = '—';
export const RESTRICTED_VALUE = 'Hidden for your role';

const isBlank = (value: unknown): boolean =>
  value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

const text = (value: unknown): string => (isBlank(value) ? EMPTY_VALUE : String(value).trim());

/** "1,234.5": a quantity without trailing zeros. */
export function formatFabNumber(value: unknown): string {
  if (isBlank(value) || Number.isNaN(Number(value))) return EMPTY_VALUE;
  return Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** "$1,234.50", or the dash when nothing was entered. */
export function formatFabMoney(value: unknown): string {
  if (isBlank(value) || Number.isNaN(Number(value))) return EMPTY_VALUE;
  return formatCurrency(value);
}

/**
 * "3 Nov 2026" for a day, "3 Nov 2026, 2:05 PM" when the time of day matters.
 * Server times are already in the shop's time zone (see lib/app-timezone).
 */
export function formatFabDate(value: unknown): string {
  if (isBlank(value)) return EMPTY_VALUE;
  const raw = String(value).trim();
  const date = parseISO(raw);
  if (isNaN(date.getTime())) return raw;
  const dayOnly = raw.length <= 10 || (date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0);
  return format(date, dayOnly ? 'd MMM yyyy' : 'd MMM yyyy, h:mm a');
}

/** "Yes" / "No", or the dash when the answer was never recorded. */
export function formatYesNo(value: unknown): string {
  if (value === null || value === undefined) return EMPTY_VALUE;
  return value ? 'Yes' : 'No';
}

const defaultStageName = (stage: string): string =>
  stage.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

const field = (key: string, label: string, value: string): FabInfoField => ({ key, label, value });

const money = (key: string, label: string, value: unknown, allowed: boolean): FabInfoField =>
  allowed ? field(key, label, formatFabMoney(value)) : { key, label, value: RESTRICTED_VALUE, restricted: true };

const asRecord = (value: unknown): FabRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as FabRecord) : {};

const STATUS_LABELS: Record<string, string> = {
  active: 'Active',
  on_hold: 'On hold',
  archived: 'Archived',
  deleted: 'Deleted',
};

/** The checkboxes of the FAB form. A ticked box is stored as "<stage>_needed = false". */
const NOT_NEEDED_BOXES: { key: string; label: string }[] = [
  { key: 'template_needed', label: 'Template not needed' },
  { key: 'drafting_needed', label: 'Draft not needed' },
  { key: 'slab_smith_cust_needed', label: 'SlabSmith (Cust) not needed' },
  { key: 'slab_smith_ag_needed', label: 'SlabSmith (AG) not needed' },
  { key: 'sct_needed', label: 'SCT not needed' },
  { key: 'final_programming_needed', label: 'No FP needed' },
];

const LINEAR_FEET: { key: string; label: string }[] = [
  { key: 'wj_linft', label: 'Waterjet linear ft' },
  { key: 'saw_cut_lnft', label: 'Saw cut linear ft' },
  { key: 'edging_linft', label: 'Edging linear ft' },
  { key: 'cnc_linft', label: 'CNC linear ft' },
  { key: 'miter_linft', label: 'Miter linear ft' },
  { key: 'saw_miter_lnft', label: 'Saw miter linear ft' },
  { key: 'wj_miter_lnft', label: 'Waterjet miter linear ft' },
  { key: 'total_cut_lnft', label: 'Total cut linear ft' },
];

/** True for an AG REDO FAB, or any FAB that has AG REDO details saved. */
export function hasRedoDetails(fab: FabRecord): boolean {
  return (
    /redo/i.test(String(fab.fab_type ?? '')) ||
    !isBlank(fab.cost_per_sqft) ||
    !isBlank(fab.redo_department) ||
    !isBlank(fab.redo_requested_by)
  );
}

/** Every label/value group of the view, in the order they are shown. */
export function fabInformationSections(fab: FabRecord | null | undefined, options: FabInfoOptions): FabInfoSection[] {
  if (!fab) return [];
  const job = asRecord(fab.job_details);
  const install = asRecord(fab.install_details);
  const stageName = (stage: unknown) => (isBlank(stage) ? EMPTY_VALUE : (options.stageName ?? defaultStageName)(String(stage)));
  const named = (name: unknown, id: unknown, kind: string) =>
    !isBlank(name) ? String(name).trim() : isBlank(id) ? EMPTY_VALUE : `${kind} #${id}`;

  const sections: FabInfoSection[] = [
    {
      key: 'form',
      title: 'Fab Information',
      description: 'What was entered on the FAB form.',
      fields: [
        field('fab_type', 'FAB Type', text(fab.fab_type).toUpperCase()),
        field('account_name', 'Account', text(fab.account_name)),
        field('job_name', 'Job Name', text(job.name)),
        field('job_number', 'Job Number', text(job.job_number)),
        field('input_area', 'Area (s)', text(fab.input_area)),
        field('stone_type_name', 'Stone Type', text(fab.stone_type_name)),
        field('stone_color_name', 'Stone Color', text(fab.stone_color_name)),
        field('stone_thickness_value', 'Stone Thickness (cm)', text(fab.stone_thickness_value)),
        field('edge_name', 'Edge', text(fab.edge_name)),
        field('total_sqft', 'Total Sq Ft', formatFabNumber(fab.total_sqft)),
        money('revenue', 'Revenue ($)', fab.revenue, options.canSeeRevenue),
        money('cost_of_stone', 'Cost of Stone ($)', fab.cost_of_stone, options.canSeeCost),
        money('gp', 'GP ($)', fab.gp, options.canSeeRevenue),
        field('sales_person_name', 'Sales Person', text(fab.sales_person_name)),
      ],
    },
    {
      key: 'not_needed',
      title: 'Stages not needed',
      description: 'The boxes ticked on the FAB form. "Yes" means the FAB skips that stage.',
      fields: NOT_NEEDED_BOXES.map(({ key, label }) =>
        field(key, label, fab[key] === null || fab[key] === undefined ? EMPTY_VALUE : formatYesNo(!fab[key])),
      ),
    },
  ];

  if (hasRedoDetails(fab)) {
    sections.push({
      key: 'redo',
      title: 'AG REDO details',
      description: 'Who the redo is charged to.',
      fields: [
        money('cost_per_sqft', 'Cost / SQFT', fab.cost_per_sqft, options.canSeeCost),
        field('redo_department', 'Department', named(fab.redo_department_name, fab.redo_department, 'Department')),
        field('redo_requested_by', 'Employee', named(fab.redo_requested_by_name, fab.redo_requested_by, 'Employee')),
        field('redo_total_sqft', 'Redo total sq ft', formatFabNumber(fab.redo_total_sqft)),
      ],
    });
  }

  sections.push(
    {
      key: 'measurements',
      title: 'Pieces and linear feet',
      description: 'Entered at the cut list and in programming.',
      fields: [
        field('no_of_pieces', 'No. of pieces', formatFabNumber(fab.no_of_pieces)),
        ...LINEAR_FEET.map(({ key, label }) => field(key, label, formatFabNumber(fab[key]))),
        field('wj_time_minutes', 'Waterjet time (minutes)', formatFabNumber(fab.wj_time_minutes)),
        field('slabsmith_time_minutes', 'SlabSmith time (minutes)', formatFabNumber(fab.slabsmith_time_minutes)),
      ],
    },
    {
      key: 'dates',
      title: 'Dates',
      fields: [
        field('created_at', 'FAB created', formatFabDate(fab.created_at)),
        field('templating_schedule_start_date', 'Templating scheduled', formatFabDate(fab.templating_schedule_start_date)),
        field('templating_schedule_due_date', 'Templating due', formatFabDate(fab.templating_schedule_due_date)),
        field(
          'template_completed_date',
          'Template completed',
          formatFabDate(fab.template_completed_date ?? fab.templating_actual_end_date),
        ),
        field('predraft_completed_date', 'Pre-draft review completed', formatFabDate(fab.predraft_completed_date)),
        field('drafter_assigned_at', 'Drafter assigned', formatFabDate(fab.drafter_assigned_at)),
        field('draft_completed_date', 'Draft completed', formatFabDate(fab.draft_completed_date)),
        field('slabsmith_completed_date', 'SlabSmith completed', formatFabDate(fab.slabsmith_completed_date)),
        field('sct_completed_date', 'SCT completed', formatFabDate(fab.sct_completed_date ?? fab.sales_ct_completed_date)),
        field('revision_requested_date', 'Revision requested', formatFabDate(fab.revision_requested_date)),
        field('revision_submitted_date', 'Revision submitted', formatFabDate(fab.revision_submitted_date)),
        field('revision_completed_date', 'Revision completed', formatFabDate(fab.revision_completed_date)),
        field(
          'final_programming_completed_date',
          'Final programming completed',
          formatFabDate(fab.final_programming_completed_date),
        ),
        field('confirmed_date', 'Final programming confirmed', formatFabDate(fab.confirmed_date)),
        field('shop_date_schedule', 'Shop date', formatFabDate(fab.shop_date_schedule)),
        field('shop_est_completion_date', 'Shop estimated completion', formatFabDate(fab.shop_est_completion_date)),
        field('scheduled_install_date', 'Install scheduled', formatFabDate(install.scheduled_install_date)),
        field('installation_date', 'Installation date', formatFabDate(fab.installation_date)),
        field('actual_install_date', 'Install completed', formatFabDate(install.actual_install_date)),
        field('updated_at', 'Last updated', formatFabDate(fab.updated_at)),
      ],
    },
    {
      key: 'progress',
      title: 'Stage progress',
      fields: [
        field('status', 'Status', STATUS_LABELS[String(fab.status_slug ?? '')] ?? text(fab.status_slug)),
        field('current_stage', 'Current stage', stageName(fab.current_stage)),
        field('next_stage', 'Next stage', stageName(fab.next_stage)),
        field('template_received', 'Template received', formatYesNo(fab.template_received)),
        field('template_review_complete', 'Template review complete', formatYesNo(fab.template_review_complete)),
        field('draft_completed', 'Draft completed', formatYesNo(fab.draft_completed)),
        field('cad_review_complete', 'CAD review complete', formatYesNo(fab.cad_review_complete)),
        field('slab_smith_used', 'SlabSmith used', formatYesNo(fab.slab_smith_used)),
        field('slab_smith_approved', 'SlabSmith approved', formatYesNo(fab.slab_smith_approved)),
        field('block_drawing_approved', 'Block drawing approved', formatYesNo(fab.block_drawing_approved)),
        field('sct_completed', 'SCT completed', formatYesNo(fab.sct_completed)),
        field('revised', 'Sent back for revision', formatYesNo(fab.revised)),
        field('cutlist_complete', 'Cut list complete', formatYesNo(fab.cutlist_complete)),
        field('fp_not_needed', 'Final programming skipped at the cut list', formatYesNo(fab.fp_not_needed)),
        field('final_programming_complete', 'Final programming complete', formatYesNo(fab.final_programming_complete)),
        field('has_pending_shop_revision', 'Shop revision pending', formatYesNo(fab.has_pending_shop_revision)),
        field('install_confirm', 'Install confirmed', formatYesNo(fab.install_confirm)),
        field('install_completed', 'Install completed', formatYesNo(install.is_completed)),
      ],
    },
    {
      key: 'people',
      title: 'People',
      fields: [
        field('sales_person', 'Sales person', text(fab.sales_person_name)),
        field('technician_name', 'Templating technician', text(fab.technician_name)),
        field('drafter_name', 'Drafter', text(fab.drafter_name)),
        field('drafter_assigned_by_name', 'Drafter assigned by', text(fab.drafter_assigned_by_name)),
        field('installer_name', 'Installer', text(install.installer_name)),
        field(
          'install_crew',
          'Extra install crew',
          [install.extra_crew_1_name, install.extra_crew_2_name, install.extra_crew_3_name]
            .filter((name) => !isBlank(name))
            .join(', ') || EMPTY_VALUE,
        ),
        field('created_by', 'Created by', named(fab.created_by_name, fab.created_by, 'Employee')),
        field('updated_by', 'Last updated by', named(fab.updated_by_name, fab.updated_by, 'Employee')),
      ],
    },
    {
      key: 'account',
      title: 'Account contact',
      fields: [
        field('account_number', 'Account number', text(fab.account_number)),
        field('account_contact_person', 'Contact person', text(fab.account_contact_person)),
        field('account_email', 'Email', text(fab.account_email)),
        field('account_phone', 'Phone', text(fab.account_phone)),
      ],
    },
  );

  const storedNote = Array.isArray(fab.notes) ? fab.notes[0] : fab.notes;
  const migrated = migratedNoteFields(storedNote);
  if (fab.is_migrated || migrated.length > 0) {
    sections.push({
      key: 'migrated',
      title: 'Migrated data',
      description: 'Brought over from the old system with this FAB.',
      fields: [
        field('migration_source', 'Source', text(fab.migration_source)),
        ...migrated.map(({ label, value }) => field(`migrated:${label}`, label, value)),
      ],
    });
  }

  return sections;
}

export interface FabInfoNote {
  id: string;
  text: string;
  /** '' when nobody is recorded (notes typed on the FAB form carry no name). */
  author: string;
  /** Formatted date, '' when not recorded. */
  at: string;
}

export interface FabInfoNoteGroup {
  key: string;
  label: string;
  notes: FabInfoNote[];
}

/** The most FAB notes the details payload carries; the Activity tab lists them all. */
export const FAB_NOTES_IN_DETAILS = 10;

const plainNotes = (value: unknown, prefix: string): FabInfoNote[] =>
  (Array.isArray(value) ? value : isBlank(value) ? [] : [value])
    .filter((note) => typeof note === 'string' && note.trim() !== '')
    .map((note, index) => ({ id: `${prefix}-${index}`, text: String(note).trim(), author: '', at: '' }));

/**
 * Notes grouped by where they were written: the FAB form, the job, templating,
 * then one group per stage (in the order the stages first appear).
 */
export function fabNoteGroups(
  fab: FabRecord | null | undefined,
  stageLabel: (stage: string) => string = defaultStageName,
): FabInfoNoteGroup[] {
  if (!fab) return [];
  const groups: FabInfoNoteGroup[] = [];
  const add = (key: string, label: string, notes: FabInfoNote[]) => {
    if (notes.length) groups.push({ key, label, notes });
  };

  add('form', 'FAB form', plainNotes(fab.notes, 'form'));
  add('job', 'Job', plainNotes(asRecord(fab.job_details).description, 'job'));
  add('templating', 'Templating schedule', plainNotes(fab.templating_notes, 'templating'));

  const byStage = new Map<string, FabInfoNote[]>();
  for (const raw of Array.isArray(fab.fab_notes) ? fab.fab_notes : []) {
    const note = asRecord(raw);
    if (isBlank(note.note)) continue;
    const stage = isBlank(note.stage) ? 'general' : String(note.stage);
    const list = byStage.get(stage) ?? [];
    list.push({
      id: `note-${note.id ?? `${stage}-${list.length}`}`,
      text: String(note.note).trim(),
      author: isBlank(note.created_by_name) ? '' : String(note.created_by_name).trim(),
      at: isBlank(note.created_at) ? '' : formatFabDate(note.created_at),
    });
    byStage.set(stage, list);
  }
  for (const [stage, notes] of byStage) add(`stage:${stage}`, stageLabel(stage), notes);

  return groups;
}

export interface FabFileGroup {
  key: string;
  label: string;
  count: number;
}

const filesOf = (value: unknown): unknown[] => {
  const files = asRecord(value).files;
  return Array.isArray(files) ? files : [];
};

/** How many files each stage attached to the FAB (groups without files are left out). */
export function fabFileGroups(fab: FabRecord | null | undefined): FabFileGroup[] {
  if (!fab) return [];
  const shopRevisionFiles = (Array.isArray(fab.shop_revisions) ? fab.shop_revisions : []).reduce(
    (count: number, revision) => count + filesOf(revision).length,
    0,
  );
  const groups: FabFileGroup[] = [
    { key: 'drafting', label: 'Drafting', count: filesOf(fab.draft_data).length },
    { key: 'slabsmith', label: 'SlabSmith', count: filesOf(fab.slabsmith_data).length },
    { key: 'sales_ct', label: 'SCT', count: filesOf(fab.sales_ct_data).length },
    { key: 'cnc', label: 'CNC Programming', count: filesOf(fab.cnc_data).length },
    { key: 'fab', label: 'FAB', count: Array.isArray(fab.files) ? fab.files.length : 0 },
    { key: 'operator', label: 'Shop operators', count: Array.isArray(fab.operator_files) ? fab.operator_files.length : 0 },
    { key: 'shop_revision', label: 'Shop revisions', count: shopRevisionFiles },
  ];
  return groups.filter((group) => group.count > 0);
}
