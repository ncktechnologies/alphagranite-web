import { useEffect, useRef } from 'react';
import { onlyOptionValue, singleOptionToAutoSelect } from '@/lib/single-option';

interface AutoSelectSingleOptionArgs {
  /** The option values the dropdown currently offers. */
  options: readonly string[] | null | undefined;
  /** The dropdown's current value ('' / null / undefined = nothing selected). */
  value: string | null | undefined;
  /** Called with the only option when it should be selected. */
  onSelect: (value: string) => void;
  /** Turn off while options are still loading or when the dropdown doesn't apply. */
  enabled?: boolean;
}

/**
 * Selects a dropdown's only option for the user (PMVP P1-05).
 * See `singleOptionToAutoSelect` for the rules.
 */
export function useAutoSelectSingleOption({
  options,
  value,
  onSelect,
  enabled = true,
}: AutoSelectSingleOptionArgs) {
  const autoSelectedRef = useRef<string | null>(null);
  const only = onlyOptionValue(options);

  useEffect(() => {
    if (only === undefined) {
      // Options changed to zero or several: allow auto-select again next time.
      autoSelectedRef.current = null;
      return;
    }
    if (!enabled) return;
    const pick = singleOptionToAutoSelect([only], value, autoSelectedRef.current);
    if (pick !== null) {
      autoSelectedRef.current = pick;
      onSelect(pick);
    }
  }, [only, value, enabled, onSelect]);
}
