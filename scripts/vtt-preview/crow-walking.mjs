export function crowWalking(profile, hasItem = () => true, itemWidth = () => 1) {
  const speed = profile?.speed;
  const base = Number.isInteger(speed) && speed >= 0 ? speed : null;
  const injuredSlots = [];
  const counted = new Set();
  for (let slot = 1; slot <= 10; slot++) {
    const item = profile?.['slotEntry' + slot];
    if (!item || counted.has(item) || !hasItem(item)) continue;
    counted.add(item);
    for (let cell=slot;cell<slot+itemWidth(item)&&cell<=10;cell++)
      if (profile['wound' + cell] > 0) injuredSlots.push(cell);
  }
  const walking=base === null ? null : Math.max(0, base - injuredSlots.length);
  const speedAfterConditions=profile?.Unconscious===1||profile?.Grabbed===1?0:
    profile?.Prone===1&&walking!==null?walking/2:walking;
  return {base, injuredSlots, speed:speedAfterConditions};
}
