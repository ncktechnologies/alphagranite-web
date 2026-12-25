// Notes shown on the Resurfacing Status table (R05). A FAB's notes come back
// from the API newest first, each tagged with the stage it was written on.

export interface StageNote {
  note?: string | null;
  stage?: string | null;
  created_by_name?: string | null;
}

/** The newest note written on `stage`, or null when the FAB has none. */
export const latestStageNote = (notes: unknown, stage: string): StageNote | null => {
  if (!Array.isArray(notes)) return null;
  const match = notes.find(
    (n): n is StageNote => !!n && n.stage === stage && typeof n.note === 'string' && n.note.trim() !== '',
  );
  return match ?? null;
};

/** Who wrote a note, for display next to it. */
export const stageNoteAuthor = (note: StageNote): string => note.created_by_name || 'Unknown';

/** The CSV cell for a notes column: the full note text (never truncated). */
export const stageNoteExportText = (notes: unknown, stage: string): string => {
  const latest = latestStageNote(notes, stage);
  return latest ? `${latest.note} (by ${stageNoteAuthor(latest)})` : 'No notes';
};
