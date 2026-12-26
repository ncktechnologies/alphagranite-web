import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useDeleteCustomReportMutation } from './api';
import type { SavedReport } from './types';

export function DeleteReportButton({ report, onDeleted }: { report: SavedReport; onDeleted?: () => void }) {
  const [open, setOpen] = useState(false);
  const [remove, { isLoading }] = useDeleteCustomReportMutation();

  const confirm = async () => {
    try {
      await remove(report.id).unwrap();
      toast.success('Report deleted');
      setOpen(false);
      onDeleted?.();
    } catch {
      // Shown by the base query.
    }
  };

  return (
    <>
      <Button variant="outline" mode="icon" aria-label={`Delete ${report.name}`} title="Delete" onClick={() => setOpen(true)}><Trash2 /></Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {report.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {report.shared_role_ids.length
                ? 'It also goes away for the people it is shared with. This cannot be undone.'
                : 'This cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLoading}>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={confirm} disabled={isLoading}>{isLoading ? 'Deleting…' : 'Delete report'}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
