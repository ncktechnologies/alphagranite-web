// Small dialog behind the Edit action on the Revision Analysis report: fix a revision's
// type (who it is charged to) or reason when it was entered wrongly.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCorrectRevisionMutation, useCorrectShopRevisionMutation } from '@/store/api/report';
import {
  MAX_CORRECTION_REASON_LENGTH,
  buildRevisionCorrection,
  hasCorrection,
  matchRevisionType,
  revisionTypeOptions,
  type RevisionKind,
} from '@/lib/report-corrections';

export interface RevisionCorrectionTarget {
  kind: RevisionKind;
  /** revision_id for a Sales CT revision, shop_revision_id for a shop revision. */
  id: number;
  fabId: number;
  /** The type as stored on the record. */
  type: string | null;
  /** The reason (Sales CT) or note (shop) as the report shows it. */
  reason: string | null;
}

interface RevisionCorrectionModalProps {
  target: RevisionCorrectionTarget | null;
  onClose: () => void;
}

export function RevisionCorrectionModal({ target, onClose }: RevisionCorrectionModalProps) {
  const [type, setType] = useState('');
  const [reason, setReason] = useState('');
  const [correctRevision, { isLoading: isSavingRevision }] = useCorrectRevisionMutation();
  const [correctShopRevision, { isLoading: isSavingShopRevision }] = useCorrectShopRevisionMutation();
  const isSaving = isSavingRevision || isSavingShopRevision;

  useEffect(() => {
    if (!target) return;
    setType(matchRevisionType(target.kind, target.type));
    setReason(target.reason ?? '');
  }, [target]);

  const correction = useMemo(
    () => (target ? buildRevisionCorrection(target.kind, target, { type, reason }) : null),
    [target, type, reason],
  );

  if (!target) return null;

  const isShop = target.kind === 'shop';
  const reasonLabel = isShop ? 'Revision note' : 'Revision reason';
  const canSave = !!correction && hasCorrection(correction) && !isSaving;

  const handleSave = async () => {
    if (!correction || !hasCorrection(correction)) return;
    try {
      if (isShop) {
        await correctShopRevision({ shop_revision_id: target.id, data: correction.payload }).unwrap();
      } else {
        await correctRevision({ revision_id: target.id, data: correction.payload }).unwrap();
      }
      toast.success(`Revision on FAB ${target.fabId} corrected`);
      onClose();
    } catch (error) {
      // Other failures are already shown with the server's own message.
      if ((error as { status?: number } | undefined)?.status === 404) {
        toast.error('This revision could not be found. Refresh the report and try again.');
      }
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !isSaving) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Correct revision – FAB {target.fabId}</DialogTitle>
          <DialogDescription>
            Fix the type or the {isShop ? 'note' : 'reason'} if it was entered wrongly. The change is recorded with your name.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="correction-type">Revision type</Label>
            <Select value={type} onValueChange={setType} disabled={isSaving}>
              <SelectTrigger id="correction-type">
                <SelectValue placeholder="Select revision type" />
              </SelectTrigger>
              <SelectContent>
                {revisionTypeOptions(target.kind).map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="correction-reason">{reasonLabel}</Label>
            <Textarea
              id="correction-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              maxLength={MAX_CORRECTION_REASON_LENGTH}
              disabled={isSaving}
              aria-invalid={!!correction?.error}
              placeholder={isShop ? 'What needs to be revised' : 'Why the revision was needed'}
            />
            {correction?.error && <p className="text-sm text-destructive">{correction.error}</p>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!canSave}>
            {isSaving ? 'Saving...' : 'Save correction'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
