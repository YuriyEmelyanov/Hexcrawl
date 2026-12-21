export function crowWeaponRecipe(gear: {itemId?:string;catalogue?:string}): {
  id:string;en:string;ru:string;mods:('strength'|'agility')[];tier2:number;tier3:number;
  quality?:'brutal'|'dismember';ammo?:string;reload:boolean;melee?:number;ranged?:number;hands?:number;
} | undefined;
