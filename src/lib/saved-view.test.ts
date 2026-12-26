import { describe, expect, it } from 'vitest';
import { isPreferenceKey, MANAGE_JOBS_VIEW_PREFERENCE, VIEW_ALL_FABS_VIEW_PREFERENCE } from './preferences';
import { paramsWithView, parseView, sameView, viewFromParams } from './saved-view';

const STANDARD = { install: 'incomplete', status: 'all', stage: 'all' };
const params = (query: string) => new URLSearchParams(query);

describe('parseView', () => {
  it('reads a saved view and fills in the filters it does not have', () => {
    expect(parseView({ install: 'complete', stage: 'drafting', gone: 'x' }, STANDARD)).toEqual({
      install: 'complete', status: 'all', stage: 'drafting',
    });
  });

  it('counts anything unusable as no saved view', () => {
    for (const value of [null, undefined, 'complete', 5, [], {}, { install: 3 }, { other: 'x' }]) {
      expect(parseView(value, STANDARD)).toBeNull();
    }
  });
});

describe('the view in the address', () => {
  it('names the filters that differ from the standard view, and keeps other parameters', () => {
    const query = paramsWithView(params('tab=2&stage=old'), { ...STANDARD, install: 'all' }, STANDARD, 'install');
    expect(query.toString()).toBe('tab=2&install=all');
  });

  it('names the main filter of the standard view, so a link to it is still a link to that view', () => {
    const query = paramsWithView(params('status=active'), STANDARD, STANDARD, 'install');
    expect(query.toString()).toBe('install=incomplete');
    expect(viewFromParams(query, STANDARD)).toEqual(STANDARD);
  });

  it('comes back as the same view', () => {
    const view = { install: 'complete', status: 'on_hold', stage: 'all' };
    expect(viewFromParams(paramsWithView(params(''), view, STANDARD, 'install'), STANDARD)).toEqual(view);
  });

  it('is no view at all when the address has no filter', () => {
    expect(viewFromParams(params('tab=2'), STANDARD)).toBeNull();
  });
});

it('compares views filter by filter', () => {
  expect(sameView(STANDARD, { ...STANDARD })).toBe(true);
  expect(sameView(STANDARD, { ...STANDARD, stage: 'drafting' })).toBe(false);
});

it('saves under keys the API accepts', () => {
  expect(isPreferenceKey(VIEW_ALL_FABS_VIEW_PREFERENCE) && isPreferenceKey(MANAGE_JOBS_VIEW_PREFERENCE)).toBe(true);
});
