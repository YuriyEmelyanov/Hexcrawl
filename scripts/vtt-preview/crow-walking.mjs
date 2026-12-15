export function crowWalking(profile, hasItem = () => true) {
  const speed = profile?.speed;
  const base = Number.isInteger(speed) && speed >= 0 ? speed : null;
  const injuredSlots = [];
  for (let slot = 1; slot <= 10; slot++) {
    const item = profile?.['slotEntry' + slot];
    if (item && profile['wound' + slot] > 0 && hasItem(item)) injuredSlots.push(slot);
  }
  return {base, injuredSlots, speed:base === null ? null : Math.max(0, base - injuredSlots.length)};
}
