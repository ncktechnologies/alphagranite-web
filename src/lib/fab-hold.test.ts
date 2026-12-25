import { describe, expect, it } from 'vitest';
import { describeHold, formatHoldTime, holdPersonLabel, holdReasonParam, MAX_HOLD_REASON_LENGTH } from './fab-hold';

const onHold = {
  on_hold: true,
  set_by_user: 'Jane Smith',
  set_by_user_id: 11,
  department: 'Shop',
  role: 'Shop Lead',
  set_at: '2026-12-20T14:05:00',
  reason: 'Waiting on customer sink',
  source: 'hold_event',
};

describe('holdReasonParam', () => {
  it('sends nothing when no reason was typed', () => {
    expect(holdReasonParam('')).toBeUndefined();
    expect(holdReasonParam('   ')).toBeUndefined();
    expect(holdReasonParam(null)).toBeUndefined();
    expect(holdReasonParam(undefined)).toBeUndefined();
  });

  it('trims the reason and keeps it within the API limit', () => {
    expect(holdReasonParam('  Slab cracked  ')).toBe('Slab cracked');
    expect(holdReasonParam('x'.repeat(MAX_HOLD_REASON_LENGTH + 50))).toHaveLength(MAX_HOLD_REASON_LENGTH);
  });
});

describe('holdPersonLabel', () => {
  it('shows the department after the name', () => {
    expect(holdPersonLabel(onHold)).toBe('Jane Smith (Shop)');
  });

  it('falls back to the role, then to the name alone', () => {
    expect(holdPersonLabel({ set_by_user: 'Jane Smith', department: null, role: 'Shop Lead' })).toBe('Jane Smith (Shop Lead)');
    expect(holdPersonLabel({ set_by_user: 'Jane Smith', department: '', role: null })).toBe('Jane Smith');
    expect(holdPersonLabel({ set_by_user: null, department: 'Shop', role: null })).toBe('');
  });
});

describe('describeHold', () => {
  it('says who put the FAB on hold, their department and when', () => {
    expect(describeHold(onHold)).toBe('On hold by Jane Smith (Shop) on 20 Dec 2026, 2:05 PM');
  });

  it('leaves the time out when it is missing or unreadable', () => {
    expect(describeHold({ ...onHold, set_at: null })).toBe('On hold by Jane Smith (Shop)');
    expect(describeHold({ ...onHold, set_at: 'not a date' })).toBe('On hold by Jane Smith (Shop)');
  });

  it('shows nothing for a FAB put on hold before this was recorded', () => {
    expect(describeHold({ on_hold: true, set_by_user: null, department: null, set_at: null, reason: null })).toBeNull();
  });

  it('shows nothing when the FAB is not on hold', () => {
    expect(describeHold({ ...onHold, on_hold: false })).toBeNull();
    expect(describeHold(null)).toBeNull();
    expect(describeHold(undefined)).toBeNull();
  });
});

describe('formatHoldTime', () => {
  it('formats a server timestamp', () => {
    expect(formatHoldTime('2026-11-03T09:30:00')).toBe('3 Nov 2026, 9:30 AM');
    expect(formatHoldTime(null)).toBe('');
  });
});
