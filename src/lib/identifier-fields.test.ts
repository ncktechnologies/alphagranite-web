import { describe, expect, it } from 'vitest';
import { isIdentifierKey } from './identifier-fields';

describe('isIdentifierKey', () => {
  it('treats ids and numbers as identifiers', () => {
    for (const key of ['id', 'fab_id', 'job_id', 'installer_id', 'job_number', 'job_no', 'FAB_ID']) {
      expect(isIdentifierKey(key)).toBe(true);
    }
  });

  it('leaves quantities and amounts alone', () => {
    for (const key of ['sqft', 'sq_ft', 'revenue', 'gp', 'pieces', 'no_of_pcs', 'cost_of_stone', 'revenue_per_sq_ft', 'avg_days', 'video']) {
      expect(isIdentifierKey(key)).toBe(false);
    }
  });
});
