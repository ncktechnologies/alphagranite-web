// FAB form "not needed" checkboxes: which combinations are allowed (P1-03).
// Checked when the form is saved, never as boxes are ticked, so boxes can be
// ticked in any order.

export interface FabCheckboxFlags {
  templateNotNeeded: boolean;
  draftNotNeeded: boolean;
  slabSmithCustNotNeeded: boolean;
  sctNotNeeded: boolean;
  slabSmithAGNotNeeded: boolean;
  finalProgrammingNotNeeded: boolean;
}

export const CHECKBOX_FIELD_MAP: Record<string, keyof FabCheckboxFlags> = {
  'Draft not needed': 'draftNotNeeded',
  'SS Cust not needed': 'slabSmithCustNotNeeded',
  'SS AG not needed': 'slabSmithAGNotNeeded',
  'SCT not needed': 'sctNotNeeded',
  'Final Prog not needed': 'finalProgrammingNotNeeded',
  'Template not needed': 'templateNotNeeded',
};

export const IMPOSSIBLE_SCENARIOS: string[][] = [
  ["Draft not needed"],
  ["Draft not needed", "SS Cust not needed"],
  ["Draft not needed", "SS Cust not needed", "SS AG not needed"],
  ["Draft not needed", "SS Cust not needed", "SS AG not needed", "SCT not needed"],
  ["Draft not needed", "SS Cust not needed", "SS AG not needed", "SCT not needed", "Final Prog not needed"],
  ["Template not needed", "SCT not needed"],
  ["Template not needed", "SCT not needed", "Final Prog not needed"],
  ["Template not needed", "SS Cust not needed", "SCT not needed", "Final Prog not needed"],
  ["Template not needed", "SS AG not needed", "SCT not needed", "Final Prog not needed"],
  ["Template not needed", "SS Cust not needed", "SS AG not needed", "SCT not needed", "Final Prog not needed"],
  ["SCT not needed"],
  ["SCT not needed", "Final Prog not needed"],
  ["SS Cust not needed", "SCT not needed", "Final Prog not needed"],
  ["SS AG not needed", "SCT not needed", "Final Prog not needed"],
  ["SS Cust not needed", "SS AG not needed", "SCT not needed", "Final Prog not needed"],
  ["SS Cust not needed", "SCT not needed"],
  ["SS AG not needed", "SCT not needed"],
  ["SS Cust not needed", "SS AG not needed", "SCT not needed"],
  ["SS Cust not needed", "SS AG not needed", "SCT not needed", "Final Prog not needed"],
  ["SS Cust not needed", "Final Prog not needed"],
  ["SS AG not needed", "Final Prog not needed"],
  ["Template not needed", "Draft not needed", "SS Cust not needed", "SS AG not needed", "Final Prog not needed"],
  ["Template not needed", "Draft not needed", "SS Cust not needed", "SCT not needed", "Final Prog not needed"],
  ["Template not needed", "Draft not needed"],
  ["Template not needed", "Draft not needed", "SS Cust not needed"],
  ["Template not needed", "Draft not needed", "SS Cust not needed", "SS AG not needed"],
  ["Template not needed", "Draft not needed", "SS AG not needed"],
  ["Template not needed", "Draft not needed", "SS AG not needed", "Final Prog not needed"],
  ["Template not needed", "Draft not needed", "SS Cust not needed", "Final Prog not needed"],
  ["Template not needed", "Draft not needed", "Final Prog not needed"]
];

export const getSelectedCheckboxLabels = (formData: Partial<FabCheckboxFlags>): string[] => {
  const selected: string[] = [];
  const labels = Object.entries(CHECKBOX_FIELD_MAP);

  for (const [label, field] of labels) {
    if (formData[field]) {
      selected.push(label);
    }
  }

  return selected;
};

export const isScenarioImpossible = (scenario: string[]): boolean => {
  return IMPOSSIBLE_SCENARIOS.some(impossible =>
    impossible.length === scenario.length &&
    impossible.every(item => scenario.includes(item))
  );
};

export const isCurrentStateImpossible = (formData: Partial<FabCheckboxFlags>): boolean => {
  const currentSelected = getSelectedCheckboxLabels(formData);
  return currentSelected.length > 0 && isScenarioImpossible(currentSelected);
};

// Checked when the form is submitted, not as boxes are ticked. All six may be
// ticked together; the FAB then starts at Cut List.
export const getCheckboxRuleError = (formData: Partial<FabCheckboxFlags>): string | null => {
  if (!formData.slabSmithCustNotNeeded && !formData.slabSmithAGNotNeeded) {
    return 'At least one SlabSmith checkbox must be selected.';
  }

  if (isCurrentStateImpossible(formData)) {
    return 'This checkbox combination is not allowed.';
  }

  return null;
};
