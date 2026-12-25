import { describe, expect, it } from 'vitest';
import {
  EMPTY_VALUE,
  RESTRICTED_VALUE,
  fabFileGroups,
  fabInformationSections,
  fabNoteGroups,
  formatFabDate,
  formatFabMoney,
  formatFabNumber,
  formatYesNo,
  hasRedoDetails,
  type FabInfoSection,
  type FabRecord,
} from './fab-information';

const FULL_ACCESS = { canSeeRevenue: true, canSeeCost: true };
const NO_MONEY = { canSeeRevenue: false, canSeeCost: false };

const fab = (overrides: FabRecord = {}): FabRecord => ({
  id: 100,
  fab_type: 'standard',
  account_name: 'Hill Country Homes',
  account_number: 'A-17',
  account_contact_person: 'Pat Buyer',
  account_email: 'pat@example.com',
  account_phone: '512-555-0100',
  job_details: { id: 7, name: 'Lakeway Kitchen', job_number: '24-1187', description: 'Gate code 4411' },
  input_area: 'Kitchen, Island',
  stone_type_name: 'Quartz',
  stone_color_name: 'Calacatta Gold',
  stone_thickness_value: '3',
  edge_name: 'Eased',
  total_sqft: 62.5,
  revenue: 8450,
  cost_of_stone: 2100.5,
  gp: 6349.5,
  sales_person_name: 'Sally Sales',
  template_needed: true,
  drafting_needed: true,
  slab_smith_cust_needed: false,
  slab_smith_ag_needed: true,
  sct_needed: false,
  final_programming_needed: true,
  notes: ['Customer wants the seam behind the sink'],
  templating_notes: ['Dog in the yard'],
  no_of_pieces: 6,
  wj_linft: 40,
  saw_cut_lnft: 22.25,
  edging_linft: 31,
  cnc_linft: 12,
  miter_linft: 0,
  saw_miter_lnft: null,
  wj_miter_lnft: null,
  total_cut_lnft: 62.25,
  wj_time_minutes: 45,
  created_at: '2026-11-02T09:15:00',
  created_by: 1,
  created_by_name: 'Ada Admin',
  updated_at: '2026-11-20T16:40:00',
  updated_by: 2,
  updated_by_name: 'Sam Shop',
  templating_schedule_start_date: '2026-11-03T00:00:00',
  templating_schedule_due_date: '2026-11-04T00:00:00',
  template_completed_date: '2026-11-04T14:05:00',
  shop_est_completion_date: '2026-12-01',
  current_stage: 'sales_ct',
  next_stage: 'cut_list',
  status_slug: 'on_hold',
  template_received: true,
  draft_completed: true,
  sct_completed: false,
  drafter_name: 'Cara Cad',
  drafter_assigned_by_name: 'Ada Admin',
  technician_name: 'Tom Templater',
  install_details: { installer_name: 'Ivan Install', extra_crew_1_name: 'Lee', extra_crew_2_name: null, is_completed: false },
  is_migrated: false,
  fab_notes: [
    { id: 9, stage: 'drafting', note: 'Seam moved 2 in. left', created_by_name: 'Cara Cad', created_at: '2026-11-06T10:00:00' },
    { id: 8, stage: 'templating', note: 'Template uploaded', created_by_name: 'Tom Templater', created_at: '2026-11-04T14:00:00' },
    { id: 7, stage: 'drafting', note: 'Started draft', created_by_name: 'Cara Cad', created_at: '2026-11-05T08:30:00' },
    { id: 6, stage: null, note: 'Call before delivery', created_by_name: null, created_at: null },
    { id: 5, stage: 'shop', note: '   ', created_by_name: 'Sam Shop', created_at: '2026-11-07T08:30:00' },
  ],
  draft_data: { files: [{ id: 1 }, { id: 2 }] },
  slabsmith_data: null,
  sales_ct_data: { files: [] },
  cnc_data: { files: [{ id: 3 }] },
  operator_files: [{ id: 4 }],
  shop_revisions: [{ id: 1, files: [{ id: 5 }, { id: 6 }] }, { id: 2, files: [] }],
  ...overrides,
});

const section = (sections: FabInfoSection[], key: string) => {
  const found = sections.find((s) => s.key === key);
  if (!found) throw new Error(`no section ${key}`);
  return found;
};
const valueOf = (sections: FabInfoSection[], sectionKey: string, fieldKey: string) => {
  const found = section(sections, sectionKey).fields.find((f) => f.key === fieldKey);
  if (!found) throw new Error(`no field ${sectionKey}.${fieldKey}`);
  return found.value;
};

describe('formatting', () => {
  it('writes quantities without trailing zeros and a dash when empty', () => {
    expect(formatFabNumber(62.5)).toBe('62.5');
    expect(formatFabNumber(1234)).toBe('1,234');
    expect(formatFabNumber(0)).toBe('0');
    expect(formatFabNumber(null)).toBe(EMPTY_VALUE);
    expect(formatFabNumber('abc')).toBe(EMPTY_VALUE);
  });

  it('writes money with cents, and negative AG REDO revenue with a minus sign', () => {
    expect(formatFabMoney(8450)).toBe('$8,450.00');
    expect(formatFabMoney(-312.5)).toBe('-$312.50');
    expect(formatFabMoney(undefined)).toBe(EMPTY_VALUE);
  });

  it('shows the time of day only when there is one', () => {
    expect(formatFabDate('2026-11-04T14:05:00')).toBe('4 Nov 2026, 2:05 PM');
    expect(formatFabDate('2026-11-03T00:00:00')).toBe('3 Nov 2026');
    // A plain day must not slip to the day before in US time zones.
    expect(formatFabDate('2026-12-01')).toBe('1 Dec 2026');
    expect(formatFabDate(null)).toBe(EMPTY_VALUE);
    expect(formatFabDate('soon')).toBe('soon');
  });

  it('tells "No" from "never recorded"', () => {
    expect(formatYesNo(true)).toBe('Yes');
    expect(formatYesNo(false)).toBe('No');
    expect(formatYesNo(null)).toBe(EMPTY_VALUE);
  });
});

describe('fabInformationSections', () => {
  it('is empty until the FAB has loaded', () => {
    expect(fabInformationSections(null, FULL_ACCESS)).toEqual([]);
  });

  it('starts with the FAB form, field by field in the form\'s order', () => {
    const sections = fabInformationSections(fab(), FULL_ACCESS);
    expect(sections[0].title).toBe('Fab Information');
    expect(sections[0].fields.map((f) => f.label)).toEqual([
      'FAB Type',
      'Account',
      'Job Name',
      'Job Number',
      'Area (s)',
      'Stone Type',
      'Stone Color',
      'Stone Thickness (cm)',
      'Edge',
      'Total Sq Ft',
      'Revenue ($)',
      'Cost of Stone ($)',
      'GP ($)',
      'Sales Person',
    ]);
    expect(valueOf(sections, 'form', 'fab_type')).toBe('STANDARD');
    expect(valueOf(sections, 'form', 'job_number')).toBe('24-1187');
    expect(valueOf(sections, 'form', 'total_sqft')).toBe('62.5');
    expect(valueOf(sections, 'form', 'revenue')).toBe('$8,450.00');
    expect(valueOf(sections, 'form', 'cost_of_stone')).toBe('$2,100.50');
  });

  it('shows each form checkbox as ticked or not (a ticked box is stored as "not needed")', () => {
    const sections = fabInformationSections(fab(), FULL_ACCESS);
    expect(section(sections, 'not_needed').fields.map((f) => [f.label, f.value])).toEqual([
      ['Template not needed', 'No'],
      ['Draft not needed', 'No'],
      ['SlabSmith (Cust) not needed', 'Yes'],
      ['SlabSmith (AG) not needed', 'No'],
      ['SCT not needed', 'Yes'],
      ['No FP needed', 'No'],
    ]);
  });

  it('does not guess a checkbox answer the API did not send', () => {
    const sections = fabInformationSections(fab({ sct_needed: undefined }), FULL_ACCESS);
    expect(valueOf(sections, 'not_needed', 'sct_needed')).toBe(EMPTY_VALUE);
  });

  it('hides money from people who cannot see it elsewhere, and says so', () => {
    const sections = fabInformationSections(fab({ fab_type: 'AG Redo', cost_per_sqft: 5 }), NO_MONEY);
    for (const [sectionKey, fieldKey] of [
      ['form', 'revenue'],
      ['form', 'cost_of_stone'],
      ['form', 'gp'],
      ['redo', 'cost_per_sqft'],
    ]) {
      const found = section(sections, sectionKey).fields.find((f) => f.key === fieldKey);
      expect(found?.value).toBe(RESTRICTED_VALUE);
      expect(found?.restricted).toBe(true);
    }
    const everything = JSON.stringify(sections);
    expect(everything).not.toContain('8,450');
    expect(everything).not.toContain('2,100');
    expect(everything).not.toContain('6,349');
  });

  it('shows revenue and GP without the cost of stone to someone who only sees the FAB lists', () => {
    const sections = fabInformationSections(fab(), { canSeeRevenue: true, canSeeCost: false });
    expect(valueOf(sections, 'form', 'revenue')).toBe('$8,450.00');
    expect(valueOf(sections, 'form', 'gp')).toBe('$6,349.50');
    expect(valueOf(sections, 'form', 'cost_of_stone')).toBe(RESTRICTED_VALUE);
  });

  it('adds the AG REDO details only when the FAB has them', () => {
    expect(fabInformationSections(fab(), FULL_ACCESS).some((s) => s.key === 'redo')).toBe(false);
    expect(hasRedoDetails(fab({ fab_type: 'AG REDO' }))).toBe(true);

    const sections = fabInformationSections(
      fab({
        fab_type: 'AG Redo',
        cost_per_sqft: 5,
        redo_department: 2,
        redo_department_name: 'Shop',
        redo_requested_by: 3,
        redo_requested_by_name: 'Lee Left',
        redo_total_sqft: 62.5,
      }),
      FULL_ACCESS,
    );
    expect(section(sections, 'redo').fields.map((f) => [f.label, f.value])).toEqual([
      ['Cost / SQFT', '$5.00'],
      ['Department', 'Shop'],
      ['Employee', 'Lee Left'],
      ['Redo total sq ft', '62.5'],
    ]);
  });

  it('falls back to the id when the API sent no name', () => {
    const sections = fabInformationSections(
      fab({ redo_department: 2, redo_requested_by: 3, created_by_name: null }),
      FULL_ACCESS,
    );
    expect(valueOf(sections, 'redo', 'redo_department')).toBe('Department #2');
    expect(valueOf(sections, 'redo', 'redo_requested_by')).toBe('Employee #3');
    expect(valueOf(sections, 'people', 'created_by')).toBe('Employee #1');
  });

  it('lists pieces and linear feet per activity', () => {
    const sections = fabInformationSections(fab(), FULL_ACCESS);
    expect(section(sections, 'measurements').fields.map((f) => [f.label, f.value])).toEqual([
      ['No. of pieces', '6'],
      ['Waterjet linear ft', '40'],
      ['Saw cut linear ft', '22.25'],
      ['Edging linear ft', '31'],
      ['CNC linear ft', '12'],
      ['Miter linear ft', '0'],
      ['Saw miter linear ft', EMPTY_VALUE],
      ['Waterjet miter linear ft', EMPTY_VALUE],
      ['Total cut linear ft', '62.25'],
      ['Waterjet time (minutes)', '45'],
      ['SlabSmith time (minutes)', EMPTY_VALUE],
    ]);
  });

  it('shows dates, stage progress and people', () => {
    const sections = fabInformationSections(fab(), { ...FULL_ACCESS, stageName: (stage) => (stage === 'sales_ct' ? 'SCT' : stage) });
    expect(valueOf(sections, 'dates', 'created_at')).toBe('2 Nov 2026, 9:15 AM');
    expect(valueOf(sections, 'dates', 'templating_schedule_start_date')).toBe('3 Nov 2026');
    expect(valueOf(sections, 'dates', 'template_completed_date')).toBe('4 Nov 2026, 2:05 PM');
    expect(valueOf(sections, 'dates', 'shop_est_completion_date')).toBe('1 Dec 2026');
    expect(valueOf(sections, 'dates', 'draft_completed_date')).toBe(EMPTY_VALUE);

    expect(valueOf(sections, 'progress', 'status')).toBe('On hold');
    expect(valueOf(sections, 'progress', 'current_stage')).toBe('SCT');
    expect(valueOf(sections, 'progress', 'template_received')).toBe('Yes');
    expect(valueOf(sections, 'progress', 'sct_completed')).toBe('No');
    expect(valueOf(sections, 'progress', 'cad_review_complete')).toBe(EMPTY_VALUE);

    expect(valueOf(sections, 'people', 'technician_name')).toBe('Tom Templater');
    expect(valueOf(sections, 'people', 'drafter_name')).toBe('Cara Cad');
    expect(valueOf(sections, 'people', 'installer_name')).toBe('Ivan Install');
    expect(valueOf(sections, 'people', 'install_crew')).toBe('Lee');
    expect(valueOf(sections, 'people', 'created_by')).toBe('Ada Admin');
    expect(valueOf(sections, 'people', 'updated_by')).toBe('Sam Shop');
    expect(valueOf(sections, 'account', 'account_phone')).toBe('512-555-0100');
  });

  it('names stages in plain words when no display names are given', () => {
    const sections = fabInformationSections(fab({ current_stage: 'final_programming', next_stage: null }), FULL_ACCESS);
    expect(valueOf(sections, 'progress', 'current_stage')).toBe('Final Programming');
    expect(valueOf(sections, 'progress', 'next_stage')).toBe(EMPTY_VALUE);
  });

  it('lays out migrated data as its own group instead of raw JSON', () => {
    expect(fabInformationSections(fab(), FULL_ACCESS).some((s) => s.key === 'migrated')).toBe(false);

    const sections = fabInformationSections(
      fab({ is_migrated: true, migration_source: 'caspio', notes: [{ install_date2: '2025-03-01', polish: true, empty: '' }] }),
      FULL_ACCESS,
    );
    expect(section(sections, 'migrated').fields.map((f) => [f.label, f.value])).toEqual([
      ['Source', 'caspio'],
      ['Install Date 2', '2025-03-01'],
      ['Polish', 'Yes'],
    ]);
  });
});

describe('fabNoteGroups', () => {
  it('groups notes by where they were written, stage by stage', () => {
    const groups = fabNoteGroups(fab(), (stage) => ({ drafting: 'Drafting', templating: 'Templating', general: 'General' })[stage] ?? stage);
    expect(groups.map((g) => [g.label, g.notes.map((n) => n.text)])).toEqual([
      ['FAB form', ['Customer wants the seam behind the sink']],
      ['Job', ['Gate code 4411']],
      ['Templating schedule', ['Dog in the yard']],
      ['Drafting', ['Seam moved 2 in. left', 'Started draft']],
      ['Templating', ['Template uploaded']],
      ['General', ['Call before delivery']],
    ]);
    const drafting = groups.find((g) => g.key === 'stage:drafting');
    expect(drafting?.notes[0]).toMatchObject({ author: 'Cara Cad', at: '6 Nov 2026, 10:00 AM' });
    expect(groups.find((g) => g.key === 'stage:general')?.notes[0]).toMatchObject({ author: '', at: '' });
  });

  it('leaves out migrated JSON (shown as its own group) and empty notes', () => {
    const groups = fabNoteGroups(fab({ notes: [{ polish: true }], templating_notes: null, job_details: null, fab_notes: [] }));
    expect(groups).toEqual([]);
    expect(fabNoteGroups(null)).toEqual([]);
  });
});

describe('fabFileGroups', () => {
  it('counts the files each stage attached and skips stages without any', () => {
    expect(fabFileGroups(fab())).toEqual([
      { key: 'drafting', label: 'Drafting', count: 2 },
      { key: 'cnc', label: 'CNC Programming', count: 1 },
      { key: 'operator', label: 'Shop operators', count: 1 },
      { key: 'shop_revision', label: 'Shop revisions', count: 2 },
    ]);
    expect(fabFileGroups(fab({ draft_data: null, cnc_data: null, operator_files: null, shop_revisions: null }))).toEqual([]);
  });
});
