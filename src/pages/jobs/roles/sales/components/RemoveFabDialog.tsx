import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useArchiveFabMutation, useDeleteFabMutation } from '@/store/api/job';
import { getStageDisplayName } from '@/hooks/use-job-stage';
import {
  apiErrorMessage,
  describeRemovalCleanup,
  FabRemovalAction,
  isLateStage,
  removalCopy,
  validateRemovalReason,
} from '@/lib/fab-removal';

interface RemoveFabDialogProps {
  open: boolean;
  onClose: () => void;
  action: FabRemovalAction;
  fabId: number;
  currentStage?: string | null;
  onRemoved?: () => void;
}

/** Confirm deleting or archiving a FAB after a scope change; a reason is required and audited. */
export function RemoveFabDialog({ open, onClose, action, fabId, currentStage, onRemoved }: RemoveFabDialogProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleteFab, { isLoading: isDeleting }] = useDeleteFabMutation();
  const [archiveFab, { isLoading: isArchiving }] = useArchiveFabMutation();
  const isSubmitting = isDeleting || isArchiving;
  const copy = removalCopy(action);
  const lateStage = isLateStage(currentStage);
  const stageName = currentStage ? getStageDisplayName(currentStage) : null;

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open, action, fabId]);

  const handleConfirm = async () => {
    const validationError = validateRemovalReason(reason);
    if (validationError) {
      setError(validationError);
      return;
    }
    try {
      const mutate = action === 'delete' ? deleteFab : archiveFab;
      const result = await mutate({ fab_id: fabId, reason: reason.trim() }).unwrap();
      const cleanup = describeRemovalCleanup(result);
      toast.success(`${copy.done}: FAB ${fabId}`, cleanup ? { description: cleanup } : undefined);
      onRemoved?.();
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err, `Could not ${copy.verb.toLowerCase()} the FAB.`));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isSubmitting && onClose()}>
      <DialogContent className="max-w-lg" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>
            {copy.title} {fabId}
          </DialogTitle>
          <DialogDescription>{copy.explain}</DialogDescription>
        </DialogHeader>

        {lateStage && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>This FAB is already in {stageName ?? 'a later stage'}</AlertTitle>
            <AlertDescription>
              Work is under way on it. Any running timers will be stopped, open CAD sessions ended and its shop
              schedule cleared.
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <label htmlFor="fab-removal-reason" className="text-sm font-medium">
            Reason <span className="text-destructive">*</span>
          </label>
          <Textarea
            id="fab-removal-reason"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Scope of work changed: customer removed the vanity"
            rows={3}
            maxLength={1000}
            disabled={isSubmitting}
            autoFocus
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleConfirm} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {copy.verb} FAB
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
