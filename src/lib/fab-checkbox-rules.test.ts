import { describe, expect, it } from 'vitest';
import { FabCheckboxFlags, getCheckboxRuleError } from './fab-checkbox-rules';

const NONE: FabCheckboxFlags = {
  templateNotNeeded: false,
  draftNotNeeded: false,
  slabSmithCustNotNeeded: false,
  sctNotNeeded: false,
  slabSmithAGNotNeeded: false,
  finalProgrammingNotNeeded: false,
};

const tick = (...fields: (keyof FabCheckboxFlags)[]): FabCheckboxFlags =>
  fields.reduce((flags, field) => ({ ...flags, [field]: true }), { ...NONE });

describe('getCheckboxRuleError', () => {
  it('allows the usual combinations', () => {
    expect(getCheckboxRuleError(tick('slabSmithCustNotNeeded'))).toBeNull();
    expect(getCheckboxRuleError(tick('slabSmithAGNotNeeded'))).toBeNull();
    expect(getCheckboxRuleError(tick('slabSmithCustNotNeeded', 'slabSmithAGNotNeeded', 'finalProgrammingNotNeeded'))).toBeNull();
  });

  it('allows all six ticked together (the FAB starts at Cut List)', () => {
    expect(getCheckboxRuleError(tick(
      'templateNotNeeded', 'draftNotNeeded', 'slabSmithCustNotNeeded',
      'sctNotNeeded', 'slabSmithAGNotNeeded', 'finalProgrammingNotNeeded',
    ))).toBeNull();
  });

  it('needs at least one SlabSmith box', () => {
    expect(getCheckboxRuleError(NONE)).toBe('At least one SlabSmith checkbox must be selected.');
  });

  it('rejects combinations that are not allowed', () => {
    expect(getCheckboxRuleError(tick('slabSmithCustNotNeeded', 'sctNotNeeded'))).toBe('This checkbox combination is not allowed.');
    expect(getCheckboxRuleError(tick('slabSmithAGNotNeeded', 'finalProgrammingNotNeeded'))).toBe('This checkbox combination is not allowed.');
  });

  it('only looks at the final ticks, so boxes can be ticked in any order', () => {
    // Ticking "Draft not needed" first is a disallowed state on its own…
    expect(getCheckboxRuleError(tick('draftNotNeeded'))).not.toBeNull();
    // …but it doesn't block anything: the saved combination is what's checked.
    const order: (keyof FabCheckboxFlags)[] = [
      'draftNotNeeded', 'templateNotNeeded', 'sctNotNeeded',
      'finalProgrammingNotNeeded', 'slabSmithAGNotNeeded', 'slabSmithCustNotNeeded',
    ];
    expect(getCheckboxRuleError(tick(...order))).toBeNull();
    expect(getCheckboxRuleError(tick(...[...order].reverse()))).toBeNull();
  });
});
