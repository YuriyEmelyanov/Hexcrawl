export function crowWalking(profile?: Record<string, unknown>, hasItem?: (id: string) => boolean): {
  base:number | null;
  injuredSlots:number[];
  speed:number | null;
};
