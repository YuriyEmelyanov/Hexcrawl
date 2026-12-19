// A form may have been open before another participant saved. Send only fields
// changed in this form, never the projected card or its stale snapshot.
const same = (left,right) => JSON.stringify(left) === JSON.stringify(right);

export function crowSheetChanges(baseline, draft) {
  const values = {};
  const positions = {};
  for (const field of ['name','description']) if (!same(baseline[field],draft[field])) values[field] = draft[field];
  const before = baseline.crow ?? {}, after = draft.crow ?? {};
  for (const key of new Set([...Object.keys(before),...Object.keys(after)])) {
    if (['version','edition','rolls'].includes(key) || same(before[key],after[key])) continue;
    if (key === 'wornItems') {
      const current = before[key] ?? {}, edited = after[key] ?? {};
      for (const id of new Set([...Object.keys(current),...Object.keys(edited)])) {
        if (current[id] !== edited[id]) values['crow.wornItems.'+id] = edited[id] ?? null;
      }
      continue;
    }

    if (/^(?:slotEntry(?:10|[1-9])|beltEntry[1-4]|handEntry[1-2])$/.test(key)) positions[key] = before[key] ?? null;
    values['crow.'+key] = after[key] ?? null;
  }
  return {values,positions};
}

// The field diff comes from the user's original form. The operation itself is
// new at the time Save is pressed; use the latest observed card revision then.
export function crowSaveIntent(pending, id, revision, changes) {
  const key = JSON.stringify([id,changes]);
  return pending?.key === key ? pending : {key,revision,id:crypto.randomUUID()};
}
