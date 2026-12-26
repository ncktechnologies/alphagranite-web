import { describe, expect, it } from 'vitest';
import {
  activityByline,
  activityFootnote,
  activityPerson,
  activityTitle,
  activityTypeChips,
  activityTypeMeta,
  FabActivityEvent,
  formatActivityTime,
  groupActivityByDay,
} from './fab-activity';

const event = (overrides: Partial<FabActivityEvent> = {}): FabActivityEvent => ({
  id: 'audit-3',
  at: '2026-11-03T14:05:00',
  user: 'Jane Smith',
  user_id: 11,
  department: 'Shop',
  type: 'hold',
  summary: 'Put on hold',
  details: { on_hold: true, reason: 'Waiting on customer sink' },
  ...overrides,
});

describe('activityTitle', () => {
  it('names who put the FAB on hold and their department', () => {
    expect(activityTitle(event())).toBe('On hold by Jane Smith (Shop)');
  });

  it('names who released it', () => {
    const released = event({ user: 'Ada Admin', department: 'Office', details: { on_hold: false, reason: null } });
    expect(activityTitle(released)).toBe('Released from hold by Ada Admin (Office)');
  });

  it('shows no name rather than a wrong one', () => {
    expect(activityTitle(event({ user: null, department: null }))).toBe('On hold');
  });

  it('uses the summary for everything else', () => {
    expect(activityTitle(event({ type: 'stage', summary: 'FAB 100 moved from Drafting to SCT', details: {} }))).toBe(
      'FAB 100 moved from Drafting to SCT',
    );
    expect(activityTitle(event({ type: 'timer', summary: '', details: {} }))).toBe('Timers');
  });
});

describe('activityByline', () => {
  it('puts the time and the reason after a hold', () => {
    expect(activityByline(event())).toBe('3 Nov 2026, 2:05 PM · Waiting on customer sink');
  });

  it('says when no reason was given for a hold, but not for a release or an older hold', () => {
    expect(activityByline(event({ details: { on_hold: true, reason: null } }))).toBe(
      '3 Nov 2026, 2:05 PM · No reason was given',
    );
    expect(activityByline(event({ details: { on_hold: false, reason: null } }))).toBe('3 Nov 2026, 2:05 PM');
    expect(activityByline(event({ details: { on_hold: true, reason: null, source: 'request_log' } }))).toBe(
      '3 Nov 2026, 2:05 PM',
    );
  });

  it('shows who and when for other events, and the stage of a note', () => {
    expect(activityByline(event({ type: 'change', details: {} }))).toBe('Jane Smith (Shop) · 3 Nov 2026, 2:05 PM');
    expect(activityByline(event({ type: 'note', details: { stage_label: 'Drafting' } }))).toBe(
      'Jane Smith (Shop) · 3 Nov 2026, 2:05 PM · Drafting',
    );
    expect(activityByline(event({ type: 'stage', user: null, department: null, details: {} }))).toBe(
      '3 Nov 2026, 2:05 PM',
    );
  });

  it('can show only the time of day under a day heading', () => {
    expect(activityByline(event({ type: 'change', details: {} }), { withDate: false })).toBe(
      'Jane Smith (Shop) · 2:05 PM',
    );
  });
});

describe('activityPerson and time', () => {
  it('leaves the brackets out when no department is known', () => {
    expect(activityPerson({ user: 'Jane Smith', department: null })).toBe('Jane Smith');
    expect(activityPerson({ user: '  ', department: 'Shop' })).toBe('');
  });

  it('formats a server time and survives a bad one', () => {
    expect(formatActivityTime('2026-11-03T14:05:00')).toBe('3 Nov 2026, 2:05 PM');
    expect(formatActivityTime('nope')).toBe('');
    expect(formatActivityTime(null)).toBe('');
  });
});

describe('activityTypeMeta', () => {
  it('gives each type its own icon', () => {
    const icons = ['hold', 'stage', 'change', 'schedule', 'shop_plan', 'revision', 'cost', 'removal', 'timer', 'note', 'file', 'created'].map(
      (type) => activityTypeMeta(type).icon,
    );
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('shows a release differently from a hold', () => {
    expect(activityTypeMeta(event())).toMatchObject({ icon: 'pause', tone: 'warning' });
    expect(activityTypeMeta(event({ details: { on_hold: false } }))).toMatchObject({ icon: 'play', tone: 'success' });
  });

  it('copes with a type it has never seen', () => {
    expect(activityTypeMeta('sink_log')).toMatchObject({ label: 'Other' });
  });
});

describe('activityFootnote', () => {
  it('explains facts worked out from older records', () => {
    expect(activityFootnote(event({ details: { source: 'request_log' } }))).toContain('works today');
    expect(activityFootnote(event({ type: 'stage', details: { source: 'fab_dates' } }))).toContain('was not recorded');
    expect(activityFootnote(event())).toBeNull();
  });
});

describe('groupActivityByDay', () => {
  it('puts events under day headings in the order they came', () => {
    const days = groupActivityByDay([
      event({ id: 'a', at: '2026-11-03T16:00:00' }),
      event({ id: 'b', at: '2026-11-03T09:00:00' }),
      event({ id: 'c', at: '2026-11-02T12:00:00' }),
    ]);
    expect(days.map((day) => [day.key, day.label, day.events.map((e) => e.id)])).toEqual([
      ['2026-11-03', 'Tuesday, 3 November 2026', ['a', 'b']],
      ['2026-11-02', 'Monday, 2 November 2026', ['c']],
    ]);
  });

  it('keeps events whose time cannot be read', () => {
    expect(groupActivityByDay([event({ at: 'nope' })])[0].label).toBe('Date not recorded');
    expect(groupActivityByDay([])).toEqual([]);
  });
});

describe('activityTypeChips', () => {
  it('lists only types that have events, in the given order, with counts', () => {
    expect(activityTypeChips(['hold', 'stage', 'timer', 'note'], { timer: 3, hold: 2, note: 0 })).toEqual([
      { type: 'hold', label: 'On hold', count: 2 },
      { type: 'timer', label: 'Timers', count: 3 },
    ]);
  });

  it('falls back to the counted types', () => {
    expect(activityTypeChips(undefined, { note: 1 })).toEqual([{ type: 'note', label: 'Notes', count: 1 }]);
    expect(activityTypeChips(undefined, undefined)).toEqual([]);
  });
});
