import type {HeroCard, CrowSheetChange} from '../../src/vttHeroCards';
export function crowSheetChanges(baseline: Pick<HeroCard,'name' | 'description' | 'crow'>, draft: Pick<HeroCard,'name' | 'description' | 'crow'>): CrowSheetChange;
