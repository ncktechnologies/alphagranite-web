import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MAX_HOLD_REASON_LENGTH } from '@/lib/fab-hold';

interface HoldReasonDialogProps {
  open: boolean;
  fabId: number | string | null;
  /** Called with what was typed (may be empty: the reason is optional). */
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

/** Asks for an optional reason before a FAB is put ON HOLD; who, their department and the time are saved with it. */
export function HoldReasonDialog({ open, fabId, onConfirm, onCancel }: HoldReasonDialogProps) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open, fabId]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="max-w-lg" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>Put FAB {fabId} on hold</DialogTitle>
          <DialogDescription>
            The FAB shows as ON HOLD everywhere. Your name, department and the time are saved with it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <label htmlFor="fab-hold-reason" className="text-sm font-medium">
            Reason <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Textarea
            id="fab-hold-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Waiting on the customer's sink"
            rows={3}
            maxLength={MAX_HOLD_REASON_LENGTH}
            autoFocus
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(reason)}>Put on hold</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
