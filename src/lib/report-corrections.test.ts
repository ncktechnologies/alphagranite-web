import { describe, expect, it } from 'vitest';
import {
  MAX_CORRECTION_REASON_LENGTH,
  SALES_CT_REVISION_TYPE_OPTIONS,
  SHOP_REVISION_TYPE_OPTIONS,
  buildRedoCorrection,
  buildRevisionCorrection,
  hasCorrection,
  matchRevisionType,
  revisionTypeOptions,
} from './report-corrections';

describe('revision type choices', () => {
  it('offers the choices of the request forms', () => {
    expect(SALES_CT_REVISION_TYPE_OPTIONS.map((o) => o.value)).toEqual(['cad', 'client', 'sales', 'template']);
    expect(SALES_CT_REVISION_TYPE_OPTIONS.map((o) => o.label)).toEqual(['CAD', 'Client', 'Sales', 'Template']);
    expect(SHOP_REVISION_TYPE_OPTIONS.map((o) => o.value)).toEqual([
      'Final Programming',
      'CNC Programming',
      'Material Issue',
    ]);
    expect(revisionTypeOptions('sales_ct')).toBe(SALES_CT_REVISION_TYPE_OPTIONS);
    expect(revisionTypeOptions('shop')).toBe(SHOP_REVISION_TYPE_OPTIONS);
  });

  it('matches what is stored whatever its case', () => {
    expect(matchRevisionType('sales_ct', 'CAD')).toBe('cad');
    expect(matchRevisionType('sales_ct', ' client ')).toBe('client');
    expect(matchRevisionType('shop', 'cnc programming')).toBe('CNC Programming');
  });

  it('opens empty for a value that is not one of the choices', () => {
    expect(matchRevisionType('sales_ct', 'SHOP')).toBe('');
    expect(matchRevisionType('shop', 'shop')).toBe(''); // the report's placeholder for "no type"
    expect(matchRevisionType('shop', null)).toBe('');
    expect(matchRevisionType('sales_ct', undefined)).toBe('');
  });
});

describe('buildRevisionCorrection', () => {
  const original = { type: 'cad', reason: 'Faucet hole missing' };

  it('sends only the type when only the type changed', () => {
    const result = buildRevisionCorrection('sales_ct', original, { type: 'client', reason: 'Faucet hole missing' });
    expect(result).toEqual({ payload: { revision_type: 'client' }, error: null });
    expect(hasCorrection(result)).toBe(true);
  });

  it('sends only the reason when only the reason changed', () => {
    const result = buildRevisionCorrection('sales_ct', original, { type: 'cad', reason: '  Client moved the faucet ' });
    expect(result.payload).toEqual({ revision_reason: 'Client moved the faucet' });
  });

  it('sends both when both changed', () => {
    const result = buildRevisionCorrection('sales_ct', original, { type: 'sales', reason: 'Wrong sink ordered' });
    expect(result.payload).toEqual({ revision_type: 'sales', revision_reason: 'Wrong sink ordered' });
  });

  it('has nothing to send when nothing changed', () => {
    const result = buildRevisionCorrection('sales_ct', { type: 'CAD', reason: 'Faucet hole missing ' }, {
      type: 'cad',
      reason: 'Faucet hole missing',
    });
    expect(result).toEqual({ payload: {}, error: null });
    expect(hasCorrection(result)).toBe(false);
  });

  it('uses the shop revision field names for a shop revision', () => {
    const result = buildRevisionCorrection(
      'shop',
      { type: 'CNC Programming', reason: 'Sink cutout off' },
      { type: 'Material Issue', reason: 'Slab cracked' },
    );
    expect(result.payload).toEqual({ shop_revision_type: 'Material Issue', revision_note: 'Slab cracked' });
  });

  it('lets a type be chosen for a shop revision saved without one', () => {
    const result = buildRevisionCorrection('shop', { type: 'shop', reason: 'Sink cutout off' }, {
      type: 'Final Programming',
      reason: 'Sink cutout off',
    });
    expect(result.payload).toEqual({ shop_revision_type: 'Final Programming' });
  });

  it('leaves an unrecognised stored type alone when no choice is made', () => {
    const result = buildRevisionCorrection('sales_ct', { type: 'SHOP', reason: 'Old import' }, {
      type: '',
      reason: 'Seam in the wrong place',
    });
    expect(result.payload).toEqual({ revision_reason: 'Seam in the wrong place' });
  });

  it('refuses to blank out a reason', () => {
    const result = buildRevisionCorrection('sales_ct', original, { type: 'client', reason: '   ' });
    expect(result).toEqual({ payload: {}, error: 'Enter the reason.' });
    expect(hasCorrection(result)).toBe(false);
  });

  it('accepts a blank reason that was blank already', () => {
    const result = buildRevisionCorrection('sales_ct', { type: 'cad', reason: null }, { type: 'client', reason: '' });
    expect(result).toEqual({ payload: { revision_type: 'client' }, error: null });
  });

  it('refuses a reason longer than the API accepts', () => {
    const result = buildRevisionCorrection('sales_ct', original, {
      type: 'cad',
      reason: 'x'.repeat(MAX_CORRECTION_REASON_LENGTH + 1),
    });
    expect(result.error).toBe('The reason can be at most 2000 characters.');
    expect(
      buildRevisionCorrection('sales_ct', original, { type: 'cad', reason: 'x'.repeat(MAX_CORRECTION_REASON_LENGTH) }).error,
    ).toBeNull();
  });
});

describe('buildRedoCorrection', () => {
  const original = { cost_per_sqft: 101.4, department: 'Fabrication', person_name: 'Ann Lee', reason: 'Chipped at the sink' };
  const unchanged = { costPerSqft: '101.4', department: 'Fabrication', personName: 'Ann Lee', reason: 'Chipped at the sink' };

  it('sends only the department when only the department changed', () => {
    const result = buildRedoCorrection(original, { ...unchanged, department: 'Install' });
    // No cost (it would recalculate the total cost and revenue) and no person (looked up by name).
    expect(result).toEqual({ payload: { department: 'Install' }, error: null });
  });

  it('sends only the reason when only the reason changed', () => {
    expect(buildRedoCorrection(original, { ...unchanged, reason: ' Measured wrong on site ' }).payload).toEqual({
      reason: 'Measured wrong on site',
    });
  });

  it('has nothing to send when nothing changed', () => {
    const result = buildRedoCorrection(original, { ...unchanged, costPerSqft: '101.40', department: 'fabrication' });
    expect(result.payload).toEqual({});
    expect(hasCorrection(result)).toBe(false);
  });

  it('sends a changed cost as a number', () => {
    expect(buildRedoCorrection(original, { ...unchanged, costPerSqft: '120.5' }).payload).toEqual({ cost_per_sqft: 120.5 });
  });

  it('sends a cost entered for a redo that had none', () => {
    expect(
      buildRedoCorrection({ ...original, cost_per_sqft: null }, { ...unchanged, costPerSqft: '0' }).payload,
    ).toEqual({ cost_per_sqft: 0 });
  });

  it('does not send fields left empty', () => {
    const result = buildRedoCorrection(original, { costPerSqft: '', department: '', personName: '', reason: '' });
    expect(result).toEqual({ payload: {}, error: null });
  });

  it('refuses a cost that is not a number or is negative', () => {
    expect(buildRedoCorrection(original, { ...unchanged, costPerSqft: 'abc' }).error).toMatch(/cost per sq ft/i);
    expect(buildRedoCorrection(original, { ...unchanged, costPerSqft: '-1' }).error).toMatch(/cost per sq ft/i);
  });

  it('sends a newly chosen person', () => {
    expect(buildRedoCorrection(original, { ...unchanged, personName: 'Bo Diaz' }).payload).toEqual({ person_name: 'Bo Diaz' });
  });
});
