import { describe, expect, it } from 'vitest';
import { placeColumnAfter } from './column-order';

const ids = (columns: { id?: string }[]) => columns.map((column) => column.id);

describe('placeColumnAfter', () => {
  it('moves ON HOLD from the end to right after the 3-dot actions column (P1-15)', () => {
    const columns = [
      { id: 'select' },
      { id: 'actions' },
      { id: 'shop_est_completion_date' },
      { id: 'fab_type' },
      { id: 'fab_id' },
      { id: 'on_hold' },
      { id: 'notes' },
    ];
    expect(ids(placeColumnAfter(columns, 'on_hold', 'actions'))).toEqual([
      'select',
      'actions',
      'on_hold',
      'shop_est_completion_date',
      'fab_type',
      'fab_id',
      'notes',
    ]);
    // The input is left alone.
    expect(ids(columns)[5]).toBe('on_hold');
  });

  it('puts it before FAB Type when FAB Type follows the actions column directly', () => {
    const columns = [{ id: 'actions' }, { id: 'fab_type' }, { id: 'on_hold' }];
    expect(ids(placeColumnAfter(columns, 'on_hold', 'actions'))).toEqual(['actions', 'on_hold', 'fab_type']);
  });

  it('keeps the order when it is already in place', () => {
    const columns = [{ id: 'actions' }, { id: 'on_hold' }, { id: 'fab_type' }];
    expect(ids(placeColumnAfter(columns, 'on_hold', 'actions'))).toEqual(['actions', 'on_hold', 'fab_type']);
  });

  it('keeps the original order when either column is missing', () => {
    const columns = [{ id: 'actions' }, { id: 'fab_type' }];
    expect(ids(placeColumnAfter(columns, 'on_hold', 'actions'))).toEqual(['actions', 'fab_type']);
    const noActions = [{ id: 'fab_type' }, { id: 'on_hold' }];
    expect(ids(placeColumnAfter(noActions, 'on_hold', 'actions'))).toEqual(['fab_type', 'on_hold']);
  });
});
