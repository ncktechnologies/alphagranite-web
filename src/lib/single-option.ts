/**
 * Auto-selecting a dropdown that has only one option (PMVP P1-05).
 *
 * When a required dropdown offers exactly one choice there is nothing for the
 * user to decide, so we pick it for them. The dropdown stays visible, so the
 * user can still see what was chosen.
 */

/** The only option's value, or undefined when there are zero or several options. */
export function onlyOptionValue(options: readonly string[] | null | undefined): string | undefined {
  return options && options.length === 1 ? options[0] : undefined;
}

/**
 * The value to auto-select now, or null to leave the dropdown alone.
 *
 * - Only when there is exactly one option and nothing is selected yet.
 * - `alreadyAutoSelected` is the option we filled in last time. If the user
 *   cleared it afterwards we don't put it back; we only fill it again once the
 *   options change (e.g. a different account is picked).
 */
export function singleOptionToAutoSelect(
  options: readonly string[] | null | undefined,
  currentValue: string | null | undefined,
  alreadyAutoSelected?: string | null,
): string | null {
  const only = onlyOptionValue(options);
  if (only === undefined || only === '') return null;
  if (currentValue) return null;
  if (alreadyAutoSelected === only) return null;
  return only;
}
