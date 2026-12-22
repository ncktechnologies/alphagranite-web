import { describe, expect, it } from 'vitest';
import { apiErrorMessage, describeRemovalCleanup, isLateStage, isRemovedStatus, validateRemovalReason } from './fab-removal';

describe('isLateStage', () => {
  it('warns harder once the FAB is in SCT or the Shop', () => {
    expect(isLateStage('sales_ct')).toBe(true);
    expect(isLateStage('shop')).toBe(true);
    expect(isLateStage('cut_list')).toBe(true);
    expect(isLateStage('install_scheduling')).toBe(true);
  });

  it('treats early stages and missing stages as early', () => {
    expect(isLateStage('templating')).toBe(false);
    expect(isLateStage('drafting')).toBe(false);
    expect(isLateStage(undefined)).toBe(false);
    expect(isLateStage('')).toBe(false);
  });
});

describe('isRemovedStatus', () => {
  it('knows archived and deleted', () => {
    expect(isRemovedStatus('archived')).toBe(true);
    expect(isRemovedStatus('deleted')).toBe(true);
    expect(isRemovedStatus('on_hold')).toBe(false);
    expect(isRemovedStatus(null)).toBe(false);
  });
});

describe('validateRemovalReason', () => {
  it('requires at least 3 non-space characters', () => {
    expect(validateRemovalReason('')).not.toBeNull();
    expect(validateRemovalReason('   ab  ')).not.toBeNull();
    expect(validateRemovalReason('Scope of work changed')).toBeNull();
  });
});

describe('describeRemovalCleanup', () => {
  it('summarises what was closed', () => {
    expect(
      describeRemovalCleanup({
        timers_stopped: { operator_job_timer_sessions: 1, shop_cut_plan_timer_sessions: 1 },
        cad_sessions_ended: { drafting: 1 },
        shop_plans_unscheduled: 1,
      }),
    ).toBe('2 timers stopped, 1 CAD session ended, 1 shop plan unscheduled');
  });

  it('is empty when nothing was open', () => {
    expect(describeRemovalCleanup({ timers_stopped: {}, cad_sessions_ended: {}, shop_plans_unscheduled: 0 })).toBe('');
    expect(describeRemovalCleanup(undefined)).toBe('');
  });
});

describe('apiErrorMessage', () => {
  it('reads FastAPI detail, then message, then falls back', () => {
    expect(apiErrorMessage({ data: { detail: 'FAB is already archived' } }, 'x')).toBe('FAB is already archived');
    expect(apiErrorMessage({ data: { message: 'Nope' } }, 'x')).toBe('Nope');
    expect(apiErrorMessage({ data: { detail: [{ msg: 'bad' }] } }, 'Could not delete')).toBe('Could not delete');
    expect(apiErrorMessage(undefined, 'Could not delete')).toBe('Could not delete');
  });
});
