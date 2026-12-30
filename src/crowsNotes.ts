// Capacity of the complete legacy v52 description, notes and retired effect,
// with two paragraph separators. New ordinary notes may use this capacity,
// but the combined representation must always fit without truncation.
export const crowNotesLength = 4000 + 10000 + 500 + 4;

export function crowUnifiedNotes(description:string | undefined,notes:string | undefined,legacyEffect:string | undefined):string | undefined {
  const base=!description||description===notes?notes:!notes?description:
    notes.startsWith(description+'\n\n')?notes:description+'\n\n'+notes;
  if(!legacyEffect)return base;
  // Old v52 saves may still contain this extra free-text field. Preserve it
  // in the ordinary note, not a second control; don't duplicate an identical
  // note paragraph. Old JSON remains valid until the user actually edits.
  if(!base)return legacyEffect;
  if(('\n\n'+base+'\n\n').includes('\n\n'+legacyEffect+'\n\n'))return base;
  return base+'\n\n'+legacyEffect;
}

export function crowNotesFit(description:string, crow?:{[key:string]:unknown}):boolean {
  if(!crow)return true;
  const notes=typeof crow.notes==='string'?crow.notes:undefined;
  const effect=typeof crow.temporaryEffects==='string'?crow.temporaryEffects:undefined;
  return (crowUnifiedNotes(description,notes,effect)?.length??0)<=crowNotesLength;
}
