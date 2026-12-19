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
    if (/^slotEntry(?:10|[1-9])$/.test(key)) positions[key] = before[key] ?? null;
    values['crow.'+key] = after[key] ?? null;
  }
  return {values,positions};
}
