// The "All FAB information" tab of a FAB's details page: every field of the FAB
// in one read-only place. What is shown and how it is grouped lives in
// src/lib/fab-information.ts; this file only lays it out.
import { EyeOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardHeading, CardTitle } from '@/components/ui/card';
import { FileGallery, type FileSource, type UnifiedFile } from '@/pages/jobs/components/FileGallery';
import { usePermission } from '@/hooks/use-permission';
import { getStageDisplayName } from '@/hooks/use-job-stage';
import { stageConfig } from '@/utils/note-utils';
import { cn } from '@/lib/utils';
import {
  EMPTY_VALUE,
  FAB_NOTES_IN_DETAILS,
  fabFileGroups,
  fabInformationSections,
  fabNoteGroups,
  type FabInfoField,
  type FabRecord,
} from '@/lib/fab-information';

interface FabInformationTabProps {
  fab: FabRecord;
  /** The same files the Overview tab shows. */
  fileSources: FileSource[];
  onFileClick: (file: UnifiedFile) => void;
}

function InfoField({ field }: { field: FabInfoField }) {
  const empty = field.value === EMPTY_VALUE;
  return (
    <div className="min-w-0 border-b border-border/60 pb-2">
      <dt className="text-xs text-muted-foreground">{field.label}</dt>
      <dd
        className={cn(
          'mt-0.5 text-sm break-words',
          field.restricted
            ? 'inline-flex items-center gap-1.5 italic text-muted-foreground'
            : empty
              ? 'text-muted-foreground'
              : 'font-medium text-foreground',
        )}
      >
        {field.restricted && <EyeOff className="size-3.5 shrink-0" aria-hidden />}
        {field.value}
      </dd>
    </div>
  );
}

export function FabInformationTab({ fab, fileSources, onFileClick }: FabInformationTabProps) {
  const fabPermissions = usePermission('View all FABS');
  const costPermissions = usePermission('Cost Of Stone');
  // The viewer sees the same money they already see elsewhere: revenue and GP are
  // columns of View All Fabs; cost of stone is on the FAB form and the Cost of Stone page.
  const canSeeRevenue = fabPermissions.canRead || fabPermissions.canCreate;
  const canSeeCost = fabPermissions.canCreate || costPermissions.canRead;

  const sections = fabInformationSections(fab, { canSeeRevenue, canSeeCost, stageName: getStageDisplayName });
  const noteGroups = fabNoteGroups(fab, (stage) => stageConfig[stage]?.label ?? getStageDisplayName(stage));
  const fileGroups = fabFileGroups(fab);
  const fileCount = fileGroups.reduce((sum, group) => sum + group.count, 0);
  const hasRestricted = sections.some((section) => section.fields.some((field) => field.restricted));
  const stageNoteCount = Array.isArray(fab.fab_notes) ? fab.fab_notes.length : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="border-b py-4">
          <CardHeading>
            <CardTitle>All FAB information</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Everything entered for this FAB, in one place. This view is read-only.
            </p>
          </CardHeading>
        </CardHeader>
        <CardContent className="pt-5 space-y-7">
          {sections.map((section) => (
            <section key={section.key} aria-labelledby={`fab-info-${section.key}`}>
              <h3 id={`fab-info-${section.key}`} className="text-sm font-semibold text-foreground">
                {section.title}
              </h3>
              {section.description && <p className="text-xs text-muted-foreground mt-0.5">{section.description}</p>}
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
                {section.fields.map((field) => (
                  <InfoField key={field.key} field={field} />
                ))}
              </dl>
            </section>
          ))}
          {hasRestricted && (
            <p className="text-xs text-muted-foreground">
              Revenue and cost figures are shown to people who can already see them on View All Fabs, the FAB form or
              the Cost of Stone page.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b py-4">
          <CardHeading>
            <CardTitle>Notes by stage</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Notes from the FAB form, the job, templating and each stage.
            </p>
          </CardHeading>
        </CardHeader>
        <CardContent className="pt-5 space-y-5">
          {noteGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">No notes have been written for this FAB.</p>
          ) : (
            noteGroups.map((group) => (
              <section key={group.key}>
                <h3 className="text-sm font-semibold text-foreground">
                  {group.label} <span className="font-normal text-muted-foreground">({group.notes.length})</span>
                </h3>
                <ul className="mt-2 space-y-2">
                  {group.notes.map((note) => (
                    <li key={note.id} className="rounded-md border border-border bg-muted/40 px-3 py-2">
                      <p className="text-sm text-foreground whitespace-pre-wrap break-words">{note.text}</p>
                      {(note.author || note.at) && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {[note.author, note.at].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          {stageNoteCount >= FAB_NOTES_IN_DETAILS && (
            <p className="text-xs text-muted-foreground">
              Showing the latest {FAB_NOTES_IN_DETAILS} stage notes. The Activity tab lists every note.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b py-4">
          <CardHeading>
            <CardTitle>
              Files
              {fileCount > 0 && <span className="ml-2 text-base font-normal text-muted-foreground">({fileCount})</span>}
            </CardTitle>
            {fileGroups.length > 0 && (
              <p className="text-sm text-muted-foreground mt-1">
                {fileGroups.map((group) => `${group.label}: ${group.count}`).join(' · ')}
              </p>
            )}
          </CardHeading>
        </CardHeader>
        <CardContent className="pt-5">
          <FileGallery
            sources={fileSources}
            onFileClick={onFileClick}
            defaultLayout="table"
            emptyMessage="No files have been uploaded for this FAB yet."
          />
        </CardContent>
      </Card>
    </div>
  );
}
