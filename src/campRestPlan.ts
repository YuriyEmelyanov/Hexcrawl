export const campCheckIds = ['encounter','miasma'] as const;
export type CampCheckId = typeof campCheckIds[number];
export type CampCheck = {enabled:boolean; audience:'gm'|'all'};
export type CampShelter = 'unknown'|'sheltered'|'exposed';
export type CampPlan = {
  shelter:CampShelter;
  watchers:string[];
  watchHours:number;
  checks:Record<CampCheckId,CampCheck>;
};
