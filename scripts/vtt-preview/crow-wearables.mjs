export const crowWearableLimit = 3;

export function crowWornCount(crow) {
  return Object.values(crow?.wornItems ?? {}).reduce((total, quantity) => total + quantity,0);
}

export function crowRestBlocked(crow) {
  return crowWornCount(crow) > crowWearableLimit;
}
