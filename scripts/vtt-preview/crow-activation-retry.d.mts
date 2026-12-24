import type {HeroCard} from '../../src/vttHeroCards.ts';
import type {InventoryRow} from './inventory-ui.mjs';
export function sameCrowActivationInputs(id:string,beforeCards:readonly HeroCard[]|undefined,beforeInventory:readonly InventoryRow[]|undefined,afterCards:readonly HeroCard[]|undefined,afterInventory:readonly InventoryRow[]|undefined):boolean;

import type {ClassicInventoryHolder} from './classic-inventory-ui.mjs';
export function sameClassicActivationInputs(id:string,beforeCards:readonly HeroCard[]|undefined,beforeHolders:readonly ClassicInventoryHolder[]|undefined,afterCards:readonly HeroCard[]|undefined,afterHolders:readonly ClassicInventoryHolder[]|undefined):boolean;

export function sameClassicBasicInputs(heroId:string,beforeCards:readonly HeroCard[]|undefined,afterCards:readonly HeroCard[]|undefined):boolean;
