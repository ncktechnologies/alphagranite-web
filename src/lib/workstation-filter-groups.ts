// Shop Plan calendar: the workstation filter lists machines under their shop activity
// ("All CNC", "All Miter", …). The headings and their order come from GET /workstation/by-activity;
// this file holds the tick-box rules so they can be tested without the screen.

/** A machine as the calendar filter lists it. */
export interface WorkstationOption {
  id: string;
  name: string;
}

/** One heading from GET /workstation/by-activity. */
export interface WorkstationActivityGroup {
  key: string;
  label?: string | null;
  activity_name?: string | null;
  planning_section_ids?: number[];
  workstations: {
    id: number | string;
    name?: string | null;
    is_active?: boolean;
    planning_section_id?: number | null;
    planning_section_name?: string | null;
  }[];
}

/** A heading in the filter with the machines shown under it. */
export interface WorkstationFilterGroup {
  key: string;
  label: string;
  /** The shop activity's name; missing for "Other". */
  activityName?: string | null;
  options: WorkstationOption[];
}

/** A heading narrowed by the search box; `group` is the full group its tick box acts on. */
export interface VisibleWorkstationFilterGroup extends WorkstationFilterGroup {
  group: WorkstationFilterGroup;
}

export type GroupCheckState = 'none' | 'some' | 'all';

/** Machines with no shop activity. */
export const OTHER_WORKSTATION_GROUP_KEY = 'other';
const OTHER_WORKSTATION_GROUP_LABEL = 'Other';

/**
 * Put the calendar's machines under the shop activity headings.
 *
 * `options` decides which machines are listed (and their order inside a heading); `activityGroups`
 * decides the headings and their order. A heading with no listed machine is left out. Machines the
 * grouping doesn't mention go last under "Other", so when the grouping is missing every machine is
 * still there, in one plain list.
 */
export function buildWorkstationFilterGroups(
  options: WorkstationOption[],
  activityGroups: WorkstationActivityGroup[] | null | undefined,
): WorkstationFilterGroup[] {
  const groupKeyByWorkstation = new Map<string, string>();
  const headings: WorkstationFilterGroup[] = [];

  for (const activityGroup of activityGroups ?? []) {
    if (activityGroup.key === OTHER_WORKSTATION_GROUP_KEY) continue; // rebuilt below from what's left over
    headings.push({
      key: activityGroup.key,
      label: activityGroup.label || `All ${activityGroup.activity_name ?? ''}`.trim(),
      activityName: activityGroup.activity_name ?? null,
      options: [],
    });
    for (const workstation of activityGroup.workstations ?? []) {
      const id = String(workstation.id);
      if (!groupKeyByWorkstation.has(id)) groupKeyByWorkstation.set(id, activityGroup.key);
    }
  }

  const other: WorkstationFilterGroup = {
    key: OTHER_WORKSTATION_GROUP_KEY,
    label: OTHER_WORKSTATION_GROUP_LABEL,
    activityName: null,
    options: [],
  };
  const headingByKey = new Map(headings.map((heading) => [heading.key, heading]));
  for (const option of options) {
    const heading = headingByKey.get(groupKeyByWorkstation.get(option.id) ?? '') ?? other;
    heading.options.push(option);
  }

  return [...headings, other].filter((group) => group.options.length > 0);
}

/** False when every machine sits in "Other": the filter then shows one plain list, as it always did. */
export function hasActivityHeadings(groups: WorkstationFilterGroup[]): boolean {
  return groups.some((group) => group.key !== OTHER_WORKSTATION_GROUP_KEY);
}

/** Whether none, some (the dash) or all of a heading's machines are selected. */
export function groupCheckState(group: WorkstationFilterGroup, selected: string[]): GroupCheckState {
  const picked = group.options.filter((option) => selected.includes(option.id)).length;
  if (picked === 0) return 'none';
  return picked === group.options.length ? 'all' : 'some';
}

/**
 * Tick or untick a heading. A fully selected group is cleared; otherwise every machine in it is
 * selected (a partly selected group is completed). Machines in other groups are left alone.
 */
export function toggleWorkstationGroup(group: WorkstationFilterGroup, selected: string[]): string[] {
  const ids = group.options.map((option) => option.id);
  if (groupCheckState(group, selected) === 'all') return selected.filter((id) => !ids.includes(id));
  return [...selected, ...ids.filter((id) => !selected.includes(id))];
}

/** Tick or untick one machine. */
export function toggleWorkstation(id: string, selected: string[]): string[] {
  return selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id];
}

/** Text on the filter button. */
export function workstationFilterLabel(groups: WorkstationFilterGroup[], selected: string[]): string {
  if (selected.length === 0) return 'All workstations';
  if (selected.length === 1) {
    const only = groups.flatMap((group) => group.options).find((option) => option.id === selected[0]);
    return only?.name ?? '1 workstation';
  }
  const wholeGroup = groups.find(
    (group) =>
      group.key !== OTHER_WORKSTATION_GROUP_KEY &&
      group.options.length === selected.length &&
      groupCheckState(group, selected) === 'all',
  );
  return wholeGroup ? wholeGroup.label : `${selected.length} workstations`;
}

/**
 * Narrow the list to what the search box asks for. A machine matches by name; a search that
 * matches a shop activity ("cnc", "saw") shows that whole group.
 */
export function searchWorkstationFilterGroups(
  groups: WorkstationFilterGroup[],
  search: string,
): VisibleWorkstationFilterGroup[] {
  const term = search.trim().toLowerCase();
  const withHeadings = hasActivityHeadings(groups);
  const visible: VisibleWorkstationFilterGroup[] = [];

  for (const group of groups) {
    const heading = (group.activityName ?? group.label).toLowerCase();
    const options =
      !term || (withHeadings && heading.includes(term))
        ? group.options
        : group.options.filter((option) => option.name.toLowerCase().includes(term));
    if (options.length > 0) visible.push({ ...group, options, group });
  }
  return visible;
}
