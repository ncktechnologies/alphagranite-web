import { describe, expect, it } from 'vitest';
import { latestStageNote, stageNoteExportText } from './resurfacing-notes';

// The API returns a FAB's notes newest first.
const notes = [
  { note: 'Customer wants the seam moved', stage: 'resurfacing', created_by_name: 'Maria Lopez' },
  { note: 'Slab is on rack 4', stage: 'shop', created_by_name: 'Sam Reed' },
  { note: 'Older resurfacing note', stage: 'resurfacing', created_by_name: 'Maria Lopez' },
];

describe('latestStageNote (R05)', () => {
  it('returns the newest note for the stage', () => {
    expect(latestStageNote(notes, 'resurfacing')?.note).toBe('Customer wants the seam moved');
    expect(latestStageNote(notes, 'shop')?.note).toBe('Slab is on rack 4');
  });

  it('is null when the FAB has no note for the stage', () => {
    expect(latestStageNote(notes, 'drafting')).toBeNull();
    expect(latestStageNote([], 'resurfacing')).toBeNull();
  });

  it('copes with missing or malformed notes', () => {
    expect(latestStageNote(undefined, 'resurfacing')).toBeNull();
    expect(latestStageNote(null, 'resurfacing')).toBeNull();
    expect(latestStageNote([null, { stage: 'resurfacing', note: '   ' }], 'resurfacing')).toBeNull();
  });
});

describe('stageNoteExportText (R05)', () => {
  it('exports the full note with who wrote it, not the truncated text', () => {
    const long = 'x'.repeat(400);
    expect(stageNoteExportText([{ note: long, stage: 'resurfacing', created_by_name: 'Maria Lopez' }], 'resurfacing'))
      .toBe(`${long} (by Maria Lopez)`);
  });

  it('says Unknown when the author is missing', () => {
    expect(stageNoteExportText([{ note: 'Check edges', stage: 'shop' }], 'shop')).toBe('Check edges (by Unknown)');
  });

  it('says "No notes" when there is none', () => {
    expect(stageNoteExportText(notes, 'drafting')).toBe('No notes');
  });
});
