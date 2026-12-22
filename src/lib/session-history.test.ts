import { describe, expect, it } from 'vitest';
import { sessionActionUserName } from './session-history';

describe('sessionActionUserName (P2-08)', () => {
  it("prefers the action's own user", () => {
    expect(sessionActionUserName({ user_name: 'Ben Programmer' }, { user_name: 'Anna Drafter' })).toBe('Ben Programmer');
  });

  it("falls back to the session's user, then its drafter", () => {
    expect(sessionActionUserName({}, { user_name: 'Anna Drafter' })).toBe('Anna Drafter');
    expect(sessionActionUserName({ user_name: null }, { drafter_name: 'Anna Drafter' })).toBe('Anna Drafter');
  });

  it('is null when nobody is known', () => {
    expect(sessionActionUserName({}, {})).toBeNull();
  });
});
