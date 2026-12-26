import { describe, expect, it } from 'vitest';
import {
  type WorkstationActivityGroup,
  type WorkstationFilterGroup,
  buildWorkstationFilterGroups,
  groupCheckState,
  hasActivityHeadings,
  searchWorkstationFilterGroups,
  toggleWorkstation,
  toggleWorkstationGroup,
  workstationFilterLabel,
} from './workstation-filter-groups';

// What the calendar already lists: active machines, sorted by name.
const OPTIONS = [
  { id: '1', name: 'Bridge Saw' },
  { id: '2', name: 'CNC 1' },
  { id: '3', name: 'CNC 2' },
  { id: '4', name: 'CNC 10' },
  { id: '5', name: 'Forklift' },
  { id: '6', name: 'Waterjet' },
];

// What GET /workstation/by-activity returns: headings in AG's order, machines underneath.
const API_GROUPS: WorkstationActivityGroup[] = [
  { key: 'activity-CUTWJ', label: 'All Cut - WJ', activity_name: 'CUT - WJ', workstations: [{ id: 6, name: 'Waterjet' }] },
  { key: 'activity-CUTSAW', label: 'All Cut - Saw', activity_name: 'CUT - SAW', workstations: [{ id: 1, name: 'Bridge Saw' }] },
  {
    key: 'activity-CNC',
    label: 'All CNC',
    activity_name: 'CNC',
    workstations: [{ id: 2, name: 'CNC 1' }, { id: 3, name: 'CNC 2' }, { id: 4, name: 'CNC 10' }],
  },
  { key: 'other', label: 'Other', activity_name: null, workstations: [{ id: 5, name: 'Forklift' }] },
];

const groups = buildWorkstationFilterGroups(OPTIONS, API_GROUPS);
const cnc = groups.find((g) => g.key === 'activity-CNC') as WorkstationFilterGroup;
const shape = (list: WorkstationFilterGroup[]) => list.map((g) => [g.label, g.options.map((o) => o.name)]);

describe('buildWorkstationFilterGroups', () => {
  it('lists the machines under their shop activity heading, in the order the API gives', () => {
    expect(shape(groups)).toEqual([
      ['All Cut - WJ', ['Waterjet']],
      ['All Cut - Saw', ['Bridge Saw']],
      ['All CNC', ['CNC 1', 'CNC 2', 'CNC 10']],
      ['Other', ['Forklift']],
    ]);
    expect(cnc.options.map((o) => o.id)).toEqual(['2', '3', '4']);
  });

  it('hides a heading that has no machines to show', () => {
    const withEmpty: WorkstationActivityGroup[] = [
      ...API_GROUPS.slice(0, 3),
      { key: 'activity-MITER', label: 'All Miter', activity_name: 'MITER', workstations: [] },
      // Its only machine is switched off, so the calendar doesn't list it.
      { key: 'activity-EDGING', label: 'All Edging', activity_name: 'EDGING', workstations: [{ id: 99, name: 'Old Edger' }] },
      API_GROUPS[3],
    ];
    expect(buildWorkstationFilterGroups(OPTIONS, withEmpty).map((g) => g.label)).toEqual([
      'All Cut - WJ',
      'All Cut - Saw',
      'All CNC',
      'Other',
    ]);
  });

  it('puts machines the grouping does not mention under Other, last', () => {
    const built = buildWorkstationFilterGroups([...OPTIONS, { id: '7', name: 'New Machine' }], API_GROUPS);
    expect(shape(built).at(-1)).toEqual(['Other', ['Forklift', 'New Machine']]);

    const noOtherFromApi = buildWorkstationFilterGroups(OPTIONS, API_GROUPS.slice(0, 3));
    expect(shape(noOtherFromApi).at(-1)).toEqual(['Other', ['Forklift']]);
  });

  it('keeps every machine in one plain list when the grouping is not available', () => {
    for (const missing of [undefined, null, []]) {
      const built = buildWorkstationFilterGroups(OPTIONS, missing);
      expect(shape(built)).toEqual([['Other', OPTIONS.map((o) => o.name)]]);
      expect(hasActivityHeadings(built)).toBe(false);
    }
    expect(buildWorkstationFilterGroups([], API_GROUPS)).toEqual([]);
    expect(hasActivityHeadings(groups)).toBe(true);
  });

  it('never lists a machine twice', () => {
    const duplicated: WorkstationActivityGroup[] = [
      API_GROUPS[2],
      { key: 'activity-MITER', label: 'All Miter', activity_name: 'MITER', workstations: [{ id: 2, name: 'CNC 1' }] },
    ];
    const built = buildWorkstationFilterGroups(OPTIONS.slice(1, 4), duplicated);
    expect(shape(built)).toEqual([['All CNC', ['CNC 1', 'CNC 2', 'CNC 10']]]);
  });

  it('falls back to "All <activity>" when a heading has no label', () => {
    const built = buildWorkstationFilterGroups(OPTIONS, [
      { key: 'activity-CNC', activity_name: 'CNC', workstations: [{ id: 2 }] } as WorkstationActivityGroup,
    ]);
    expect(built[0].label).toBe('All CNC');
  });
});

describe('groupCheckState', () => {
  it('is none, some or all depending on how many of its machines are selected', () => {
    expect(groupCheckState(cnc, [])).toBe('none');
    expect(groupCheckState(cnc, ['1', '6'])).toBe('none'); // other groups' machines don't count
    expect(groupCheckState(cnc, ['3'])).toBe('some');
    expect(groupCheckState(cnc, ['2', '4', '1'])).toBe('some');
    expect(groupCheckState(cnc, ['4', '3', '2'])).toBe('all');
  });

  it('is none for a group with no machines', () => {
    expect(groupCheckState({ key: 'x', label: 'All X', options: [] }, ['1'])).toBe('none');
  });
});

describe('toggleWorkstationGroup', () => {
  it('selects every machine in the group when none are selected', () => {
    expect(toggleWorkstationGroup(cnc, [])).toEqual(['2', '3', '4']);
  });

  it('keeps what is already selected elsewhere', () => {
    expect(toggleWorkstationGroup(cnc, ['6', '1'])).toEqual(['6', '1', '2', '3', '4']);
  });

  it('completes a partly selected group instead of clearing it', () => {
    expect(toggleWorkstationGroup(cnc, ['3', '6'])).toEqual(['3', '6', '2', '4']);
  });

  it('deselects every machine in the group when all are selected, leaving the rest', () => {
    expect(toggleWorkstationGroup(cnc, ['6', '2', '3', '4'])).toEqual(['6']);
    expect(toggleWorkstationGroup(cnc, ['2', '3', '4'])).toEqual([]);
  });

  it('does nothing for a group with no machines', () => {
    expect(toggleWorkstationGroup({ key: 'x', label: 'All X', options: [] }, ['1'])).toEqual(['1']);
  });
});

describe('toggleWorkstation', () => {
  it('adds or removes one machine and moves its heading between none, some and all', () => {
    let selected = toggleWorkstation('2', []);
    expect(selected).toEqual(['2']);
    expect(groupCheckState(cnc, selected)).toBe('some');

    selected = toggleWorkstation('4', toggleWorkstation('3', selected));
    expect(groupCheckState(cnc, selected)).toBe('all');

    selected = toggleWorkstation('3', selected);
    expect(selected).toEqual(['2', '4']);
    expect(groupCheckState(cnc, selected)).toBe('some');
  });
});

describe('workstationFilterLabel', () => {
  it('says all workstations when nothing is selected', () => {
    expect(workstationFilterLabel(groups, [])).toBe('All workstations');
  });

  it('names the machine when one is selected', () => {
    expect(workstationFilterLabel(groups, ['3'])).toBe('CNC 2');
    expect(workstationFilterLabel(groups, ['6'])).toBe('Waterjet');
    expect(workstationFilterLabel(groups, ['404'])).toBe('1 workstation');
  });

  it('names the heading when exactly one whole group is selected', () => {
    expect(workstationFilterLabel(groups, ['4', '2', '3'])).toBe('All CNC');
  });

  it('counts the machines for any other selection', () => {
    expect(workstationFilterLabel(groups, ['2', '3'])).toBe('2 workstations');
    expect(workstationFilterLabel(groups, ['2', '3', '4', '6'])).toBe('4 workstations');
  });

  it('does not call a plain ungrouped list "Other"', () => {
    const plain = buildWorkstationFilterGroups(OPTIONS.slice(0, 2), undefined);
    expect(workstationFilterLabel(plain, ['1', '2'])).toBe('2 workstations');
  });
});

describe('searchWorkstationFilterGroups', () => {
  it('returns every group for an empty search', () => {
    expect(shape(searchWorkstationFilterGroups(groups, '  '))).toEqual(shape(groups));
    expect(shape(searchWorkstationFilterGroups(groups, ''))).toEqual(shape(groups));
  });

  it('keeps only the matching machines, under their heading', () => {
    expect(shape(searchWorkstationFilterGroups(groups, 'cnc 1'))).toEqual([['All CNC', ['CNC 1', 'CNC 10']]]);
    expect(shape(searchWorkstationFilterGroups(groups, 'FORK'))).toEqual([['Other', ['Forklift']]]);
  });

  it('shows the whole group when the search matches its shop activity', () => {
    expect(shape(searchWorkstationFilterGroups(groups, 'saw'))).toEqual([['All Cut - Saw', ['Bridge Saw']]]);
    expect(shape(searchWorkstationFilterGroups(groups, 'cut'))).toEqual([
      ['All Cut - WJ', ['Waterjet']],
      ['All Cut - Saw', ['Bridge Saw']],
    ]);
  });

  it('keeps the full group for the heading tick box while the list is narrowed', () => {
    const [found] = searchWorkstationFilterGroups(groups, 'cnc 2');
    expect(found.options.map((o) => o.id)).toEqual(['3']);
    expect(found.group).toBe(cnc);
    expect(toggleWorkstationGroup(found.group, [])).toEqual(['2', '3', '4']);
  });

  it('returns nothing when no machine or heading matches', () => {
    expect(searchWorkstationFilterGroups(groups, 'laser')).toEqual([]);
  });

  it('does not match on the word "All" in every heading', () => {
    expect(searchWorkstationFilterGroups(groups, 'all')).toEqual([]);
  });

  it('searches a plain ungrouped list by machine name only', () => {
    const plain = buildWorkstationFilterGroups(OPTIONS, undefined);
    expect(searchWorkstationFilterGroups(plain, 'other')).toEqual([]);
    expect(shape(searchWorkstationFilterGroups(plain, 'water'))).toEqual([['Other', ['Waterjet']]]);
  });
});
