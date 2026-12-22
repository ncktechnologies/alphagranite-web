import { describe, expect, it } from 'vitest';
import { withSlabSmithName } from './slabsmith-name';

describe('withSlabSmithName (P1-16)', () => {
  it('renames every humanised spelling of the stage to SlabSmith', () => {
    expect(withSlabSmithName('Slab Smith Request')).toBe('SlabSmith');
    expect(withSlabSmithName('Slab smith request')).toBe('SlabSmith');
    expect(withSlabSmithName('slab smith request')).toBe('SlabSmith');
    expect(withSlabSmithName('Slab Smith')).toBe('SlabSmith');
    expect(withSlabSmithName('Slabsmith')).toBe('SlabSmith');
    expect(withSlabSmithName('slab_smith_request')).toBe('SlabSmith');
    expect(withSlabSmithName('slab-smith')).toBe('SlabSmith');
  });

  it('keeps the rest of the label', () => {
    expect(withSlabSmithName('Slabsmith Completed')).toBe('SlabSmith Completed');
    expect(withSlabSmithName('Send to Slab Smith processing')).toBe('Send to SlabSmith processing');
  });

  it('leaves other stage names alone', () => {
    expect(withSlabSmithName('Final Programming')).toBe('Final Programming');
    expect(withSlabSmithName('Slab Inventory')).toBe('Slab Inventory');
    expect(withSlabSmithName('')).toBe('');
  });
});
