export function crowWalking(profile, hasItem = () => true) {
  const speed = profile?.speed;
  const base = Number.isInteger(speed) && speed >= 0 ? speed : null;
  const injuredSlots = [];
  const counted = new Set();
  for (let slot = 1; slot <= 10; slot++) {
    const item = profile?.['slotEntry' + slot];
    if (!item || counted.has(item) || !hasItem(item)) continue;
    counted.add(item);
    if (profile['wound' + slot] > 0) injuredSlots.push(slot);
  }
  return {base, injuredSlots, speed:base === null ? null : Math.max(0, base - injuredSlots.length)};
}
