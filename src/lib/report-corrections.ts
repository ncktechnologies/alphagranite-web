// Correcting a wrongly entered reason / department from a report row.
//
// The option lists here are the same ones offered where a revision is first requested
// (Sales CT "Request revision", Shop Status and the operator's task page), so the
// correction dialog and the entry forms can never drift apart. The API validates against
// the same values.

export interface CorrectionOption {
  value: string;
  label: string;
}

/** Who a Sales CT revision is charged to. Stored lowercase. */
export const SALES_CT_REVISION_TYPE_OPTIONS: CorrectionOption[] = [
  { value: 'cad', label: 'CAD' },
  { value: 'client', label: 'Client' },
  { value: 'sales', label: 'Sales' },
  { value: 'template', label: 'Template' },
];

/** Which shop area a shop revision is charged to. Stored as shown. */
export const SHOP_REVISION_TYPE_OPTIONS: CorrectionOption[] = [
  { value: 'Final Programming', label: 'Final Programming' },
  { value: 'CNC Programming', label: 'CNC Programming' },
  { value: 'Material Issue', label: 'Material Issue' },
];

export const MAX_CORRECTION_REASON_LENGTH = 2000;

export type RevisionKind = 'sales_ct' | 'shop';

const REVISION_FIELDS: Record<RevisionKind, { type: string; reason: string }> = {
  sales_ct: { type: 'revision_type', reason: 'revision_reason' },
  shop: { type: 'shop_revision_type', reason: 'revision_note' },
};

export const revisionTypeOptions = (kind: RevisionKind): CorrectionOption[] =>
  kind === 'shop' ? SHOP_REVISION_TYPE_OPTIONS : SALES_CT_REVISION_TYPE_OPTIONS;

const clean = (value: unknown): string => (value == null ? '' : String(value).trim());

/**
 * The option matching what is stored on the record, or '' when it is none of the choices
 * (a shop revision saved without a type, or an old imported value) so the dropdown opens
 * empty instead of pretending something is selected.
 */
export function matchRevisionType(kind: RevisionKind, stored: unknown): string {
  const wanted = clean(stored).toLowerCase();
  if (!wanted) return '';
  return revisionTypeOptions(kind).find((option) => option.value.toLowerCase() === wanted)?.value ?? '';
}

export interface RevisionCorrectionValues {
  type: string;
  reason: string;
}

export interface CorrectionResult {
  /** Only the fields that differ from what is on record, named as the API expects them. */
  payload: Record<string, string | number>;
  /** Why the form can't be saved yet, in words for the person filling it in. */
  error: string | null;
}

/** What to send to correct a revision: only what the user actually changed. */
export function buildRevisionCorrection(
  kind: RevisionKind,
  original: { type: unknown; reason: unknown },
  edited: RevisionCorrectionValues,
): CorrectionResult {
  const fields = REVISION_FIELDS[kind];
  const payload: Record<string, string | number> = {};

  const type = matchRevisionType(kind, edited.type);
  if (type && type !== matchRevisionType(kind, original.type)) payload[fields.type] = type;

  const reason = clean(edited.reason);
  const originalReason = clean(original.reason);
  if (reason !== originalReason) {
    if (!reason) return { payload: {}, error: 'Enter the reason.' };
    if (reason.length > MAX_CORRECTION_REASON_LENGTH) {
      return { payload: {}, error: `The reason can be at most ${MAX_CORRECTION_REASON_LENGTH} characters.` };
    }
    payload[fields.reason] = reason;
  }

  return { payload, error: null };
}

export interface RedoCorrectionValues {
  costPerSqft: string;
  department: string;
  personName: string;
  reason: string;
}

export interface RedoOriginalValues {
  cost_per_sqft?: number | null;
  department?: string | null;
  person_name?: string | null;
  reason?: string | null;
}

/**
 * What to send when a redo row is edited: only what changed. Fixing the department must not
 * re-save the cost (which recalculates the redo's total cost and revenue) or look the person
 * up again by name.
 */
export function buildRedoCorrection(original: RedoOriginalValues, edited: RedoCorrectionValues): CorrectionResult {
  const payload: Record<string, string | number> = {};

  const costText = clean(edited.costPerSqft);
  if (costText !== '') {
    const cost = Number(costText);
    if (!Number.isFinite(cost) || cost < 0) {
      return { payload: {}, error: 'Enter the cost per sq ft as a number, 0 or more.' };
    }
    const originalCost = original.cost_per_sqft == null ? null : Number(original.cost_per_sqft);
    if (originalCost === null || Math.abs(cost - originalCost) > 1e-9) payload.cost_per_sqft = cost;
  }

  const department = clean(edited.department);
  if (department && department.toLowerCase() !== clean(original.department).toLowerCase()) {
    payload.department = department;
  }

  const personName = clean(edited.personName);
  if (personName && personName !== clean(original.person_name)) payload.person_name = personName;

  const reason = clean(edited.reason);
  if (reason && reason !== clean(original.reason)) payload.reason = reason;

  return { payload, error: null };
}

export const hasCorrection = (result: CorrectionResult): boolean =>
  result.error === null && Object.keys(result.payload).length > 0;
