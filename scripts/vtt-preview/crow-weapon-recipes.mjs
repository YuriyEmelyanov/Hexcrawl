import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';

// Base public cards pp. 1, 10–11. Values are the base of each damage tier, before the attack characteristic.
const rules={
  hammer:[2,4],mace:[3,6],knife:[2,4],sword:[3,6],handaxe:[2,5,'dismember'],axe:[3,7,'dismember'],
  stiletto:[2,5,'brutal'],spear:[3,7,'brutal'],flail:[3,6],maul:[4,8],glaive:[3,6],greatsword:[4,8],
  halberd:[3,7,'dismember'],greataxe:[4,9,'dismember'],pike:[3,7,'brutal'],warpick:[4,9,'brutal'],
  shortbow:[2,4],longbow:[3,6],crossbow:[4,8]
};
const prefix='crow-pt3-item-';
const stableKey=value=>typeof value==='string'?value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''):'';
export const crowAmmoId=gear=>gear?.itemId??(gear?.catalogue==='Quiver of arrows'?prefix+'quiver-of-arrows':undefined);
export const crowAmmoCapacity=gear=>[prefix+'quiver-of-arrows',prefix+'case-of-20-crossbow-bolts'].includes(crowAmmoId(gear))?20:undefined;
export function crowWeaponRecipe(gear){
  const id=gear?.itemId??prefix+stableKey(gear?.catalogue);
  if(!id.startsWith(prefix)||!Object.hasOwn(rules,id.slice(prefix.length)))return;
  const source=crowPT3BaseItemById(id);
  if(!source?.attack)return;
  const [tier2,tier3,quality]=rules[id.slice(prefix.length)];
  const mods={'2d10 + A or S':['agility','strength'],'2d10 + A':['agility'],'2d10 + S':['strength']}[source.attack];
  if(!mods)return;
  const reload=id===prefix+'crossbow';
  const ammo=reload?prefix+'case-of-20-crossbow-bolts':mods.length===1&&source.ranged?prefix+'quiver-of-arrows':undefined;
  return {id,en:source.en,ru:source.ru,mods,tier2,tier3,quality,ammo,reload,melee:source.melee,ranged:source.ranged,
    hands:id===prefix+'shortbow'?2:source.slots};
}
