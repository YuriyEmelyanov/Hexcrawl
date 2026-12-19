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
  return {base, injuredSlots, speed:base === null ? null : Math.max(0, base - injuredSlots.length)};
}
