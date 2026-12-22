import { describe, expect, it } from 'vitest';
import { onlyOptionValue, singleOptionToAutoSelect } from './single-option';

describe('onlyOptionValue', () => {
  it('returns the value when there is exactly one option', () => {
    expect(onlyOptionValue(['sales_ct'])).toBe('sales_ct');
  });

  it('returns undefined for zero, several or missing options', () => {
    expect(onlyOptionValue([])).toBeUndefined();
    expect(onlyOptionValue(['layout', 'photo_media'])).toBeUndefined();
    expect(onlyOptionValue(undefined)).toBeUndefined();
    expect(onlyOptionValue(null)).toBeUndefined();
  });
});

describe('singleOptionToAutoSelect', () => {
  it('selects the only option (the SCT stage example)', () => {
    expect(singleOptionToAutoSelect(['sales_ct'], '')).toBe('sales_ct');
    expect(singleOptionToAutoSelect(['sales_ct'], undefined)).toBe('sales_ct');
    expect(singleOptionToAutoSelect(['sales_ct'], null)).toBe('sales_ct');
  });

  it('leaves the dropdown alone when there is a choice to make', () => {
    expect(singleOptionToAutoSelect(['cad', 'client'], '')).toBeNull();
    expect(singleOptionToAutoSelect([], '')).toBeNull();
    expect(singleOptionToAutoSelect(undefined, '')).toBeNull();
  });

  it('never overrides a value that is already set', () => {
    expect(singleOptionToAutoSelect(['sales_ct'], 'sales_ct')).toBeNull();
    expect(singleOptionToAutoSelect(['J-100'], 'J-200')).toBeNull();
  });

  it('does not refill an option the user cleared after it was auto-selected', () => {
    expect(singleOptionToAutoSelect(['J-100'], '', 'J-100')).toBeNull();
  });

  it('fills again once the single option is a different one', () => {
    expect(singleOptionToAutoSelect(['J-200'], '', 'J-100')).toBe('J-200');
  });

  it('ignores an empty-string option', () => {
    expect(singleOptionToAutoSelect([''], '')).toBeNull();
  });
});
