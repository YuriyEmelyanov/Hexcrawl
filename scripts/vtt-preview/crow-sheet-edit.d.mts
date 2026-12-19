import type {HeroCard, CrowSheetChange} from '../../src/vttHeroCards';
export function crowSheetChanges(baseline: Pick<HeroCard,'name' | 'description' | 'crow'>, draft: Pick<HeroCard,'name' | 'description' | 'crow'>): CrowSheetChange;
export type CrowSaveIntent = {key:string; revision:number; id:string};
export function crowSaveIntent(pending:CrowSaveIntent | undefined,id:string,revision:number,changes:CrowSheetChange): CrowSaveIntent;
