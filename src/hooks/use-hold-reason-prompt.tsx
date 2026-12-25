import { useCallback, useRef, useState } from 'react';
import { HoldReasonDialog } from '@/components/common/HoldReasonDialog';
import { holdReasonParam } from '@/lib/fab-hold';

/** What the person answered: `confirmed` is false when they cancelled; `reason` is undefined when left empty. */
export interface HoldReasonAnswer {
  confirmed: boolean;
  reason?: string;
}

/**
 * One prompt for every ON HOLD switch. Putting a FAB on hold asks for an
 * optional reason first; releasing it goes straight through.
 *
 *   const { askHoldReason, holdReasonDialog } = useHoldReasonPrompt();
 *   const answer = await askHoldReason(fabId, checked);
 *   if (!answer.confirmed) return;
 *   await toggleFabOnHold({ fab_id: fabId, on_hold: checked, reason: answer.reason });
 *
 * Render `holdReasonDialog` once in the component.
 */
export function useHoldReasonPrompt() {
  const [fabId, setFabId] = useState<number | string | null>(null);
  const resolver = useRef<((answer: HoldReasonAnswer) => void) | null>(null);

  const settle = useCallback((answer: HoldReasonAnswer) => {
    resolver.current?.(answer);
    resolver.current = null;
    setFabId(null);
  }, []);

  const askHoldReason = useCallback((targetFabId: number | string, onHold: boolean): Promise<HoldReasonAnswer> => {
    if (!onHold) return Promise.resolve({ confirmed: true });
    // A second switch clicked while the prompt is open cancels the first.
    resolver.current?.({ confirmed: false });
    return new Promise<HoldReasonAnswer>((resolve) => {
      resolver.current = resolve;
      setFabId(targetFabId);
    });
  }, []);

  const holdReasonDialog = (
    <HoldReasonDialog
      open={fabId !== null}
      fabId={fabId}
      onConfirm={(reason) => settle({ confirmed: true, reason: holdReasonParam(reason) })}
      onCancel={() => settle({ confirmed: false })}
    />
  );

  return { askHoldReason, holdReasonDialog };
}
