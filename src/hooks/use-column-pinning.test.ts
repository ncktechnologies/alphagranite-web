import { afterEach, describe, expect, it, vi } from 'vitest';
import { readColumnPinning } from './use-column-pinning';

const stubStorage = (value: string | null) =>
  vi.stubGlobal('localStorage', { getItem: () => value, setItem: () => undefined });

afterEach(() => vi.unstubAllGlobals());

describe('readColumnPinning', () => {
  it('starts with the FAB columns locked on the left', () => {
    stubStorage(null);
    expect(readColumnPinning('shop-planning', ['actions', 'fab_id'])).toEqual({ left: ['actions', 'fab_id'], right: [] });
  });

  it("keeps the user's own lock choices", () => {
    stubStorage(JSON.stringify({ left: ['fab_info'], right: ['notes'] }));
    expect(readColumnPinning('shop-planning', ['actions'])).toEqual({ left: ['fab_info'], right: ['notes'] });
  });

  it('falls back to the default for unreadable storage', () => {
    stubStorage('{oops');
    expect(readColumnPinning('t', ['fab_id'])).toEqual({ left: ['fab_id'], right: [] });
    stubStorage(JSON.stringify({ left: 'fab_id' }));
    expect(readColumnPinning('t', ['fab_id'])).toEqual({ left: ['fab_id'], right: [] });
  });
});
