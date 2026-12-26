import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Catalog, ReportBody } from './types';

export type ReportDetails = Omit<ReportBody, 'definition'>;

interface SaveReportDialogProps {
  initial: ReportDetails;
  roles: Catalog['roles'];
  saving: boolean;
  onSave: (details: ReportDetails) => void;
  onClose: () => void;
}

/** Name, description and who else sees the report. Mount it to open it. */
export function SaveReportDialog({ initial, roles, saving, onSave, onClose }: SaveReportDialogProps) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? '');
  const [shared, setShared] = useState<number[]>(initial.shared_role_ids);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || saving) return;
    onSave({ name: name.trim(), description: description.trim() || null, shared_role_ids: shared });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Save report</DialogTitle>
            <DialogDescription>The report opens with up-to-date rows each time.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="report-name">Name</Label>
              <Input id="report-name" value={name} maxLength={120} autoFocus onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="report-description">Description (optional)</Label>
              <Textarea id="report-description" value={description} maxLength={500} rows={2} onChange={(event) => setDescription(event.target.value)} />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Share with roles</legend>
              <p className="text-xs text-muted-foreground">
                People in these roles can open and export the report if their role has the Custom Reports permission. Only you can change it.
              </p>
              <div className="grid max-h-44 grid-cols-1 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
                {roles.map((role) => (
                  <label key={role.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      size="sm"
                      checked={shared.includes(role.id)}
                      onCheckedChange={(checked) =>
                        setShared((current) => (checked === true ? [...current, role.id] : current.filter((id) => id !== role.id)))
                      }
                    />
                    <span className="min-w-0 truncate" title={role.name}>{role.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={!name.trim() || saving}>{saving ? 'Saving…' : 'Save report'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
