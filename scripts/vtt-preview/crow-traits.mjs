import rows from './crow-trait-catalog.json' with {type:'json'};
import {crowRuleLabel} from './crow-profile-locale.mjs';

export const crowTraitTrees=Object.freeze(rows.map(tree=>Object.freeze({...tree,traits:Object.freeze(
  tree.traits.map((trait,index)=>Object.freeze({...trait,tree:tree.id,page:tree.page,position:index+1,
    connected:Object.freeze(tree.edges.filter(edge=>edge.includes(index+1)).map(edge=>tree.traits[edge.find(n=>n!==index+1)-1].id))}))
)})));
const byId=new Map(crowTraitTrees.flatMap(tree=>tree.traits.map(trait=>[trait.id,trait])));
const byTree=new Map(crowTraitTrees.map(tree=>[tree.id,tree]));
export const crowTrait=id=>byId.get(id);
export const crowTraitTree=id=>byTree.get(id);
const norm=text=>String(text??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'');
const aliases=new Map();
for(const tree of crowTraitTrees)for(const trait of tree.traits.slice(0,3)){
  for(const lang of ['en','ru']){
    aliases.set(norm(tree.label[lang]+': '+trait.label[lang]),trait.id);
    // Standalone starter names are supported only if unambiguous.
  }
}
aliases.set(norm('Thievery: Sieze the Advantage'),'trait-thievery-1');
for(let a=1;a<=6;a++)for(let b=1;b<=6;b++){
  const id='crow-pt3-starter-trait-'+a+b;
  const en=crowRuleLabel('trait',id,false);
  const canonical=aliases.get(norm(en))??aliases.get(norm(en?.replace(/^Smithing:/,'Blacksmithing:')));
  if(canonical){
    aliases.set(norm(en),canonical);
    aliases.set(norm(crowRuleLabel('trait',id,true)),canonical);
  }
}
export function crowStarterTrait(crow){
  const canonical=crowRuleLabel('trait',crow?.rules?.trait?.[0],false);
  const id=aliases.get(norm(canonical??crow?.trait));
  return crowTrait(id);
}
export function crowOwnedTraits(crow) {
  const starter=crowStarterTrait(crow);
  return [...(starter?[starter]:[]),...(crow?.purchasedTraits??[]).map(crowTrait).filter(Boolean)];
}
export function crowTraitSpend(crow) {
  const spent=crow?.spentXP??0,total=crow?.xp??0;
  return {total,spent,available:Math.max(0,total-spent),restedAvailable:Math.max(0,Math.min(total,crow?.restedXP??0)-spent)};
}
// The free starter is not a purchase, and must not be paid for again.
export function readCrowTraitPurchases(crow) {
  const ids=crow.purchasedTraits,spent=crow.spentXP;
  if(ids===undefined&&spent===undefined)return true;
  if(!Array.isArray(ids)||ids.length>byId.size||new Set(ids).size!==ids.length||
      !Number.isSafeInteger(spent)||spent<0||spent>Number(crow.xp??0)||spent>Number(crow.restedXP??0))return false;
  const starter=crowStarterTrait(crow),owned=new Set(starter?[starter.id]:[]);
  let total=0;
  for(const id of ids){
    const trait=crowTrait(id);
    if(!trait||owned.has(id)||(trait.position>3&&!trait.connected.some(other=>owned.has(other))))return false;
    total+=trait.cost;owned.add(id);
  }
  return spent===total;
}
export function crowTraitEligibility(crow,id) {
  const trait=crowTrait(id);
  if(!trait||!crow)return 'invalid';
  const known=new Set(crowOwnedTraits(crow).map(t=>t.id)),xp=crowTraitSpend(crow);
  if(known.has(id))return 'owned';
  if(trait.position>3&&!trait.connected.some(other=>known.has(other)))return 'connection';
  if(trait.cost>xp.available)return 'xp';
  if(trait.cost>xp.restedAvailable)return 'rest';
  return 'available';
}
export function crowPurchaseTrait(crow,id) {
  if(crowTraitEligibility(crow,id)!=='available')return null;
  return {values:{'crow.spentXP':(crow.spentXP??0)+crowTrait(id).cost,
    'crow.purchasedTraits':[...(crow.purchasedTraits??[]),id]},positions:{}};
}

export function crowBowRangeTraits(crow,weapon,mode) {
  if(mode!=='ranged'||!['crow-pt3-item-shortbow','crow-pt3-item-longbow','crow-pt3-item-crossbow'].includes(weapon?.id))return [];
  return crowOwnedTraits(crow).filter(t=>['trait-archery-2','trait-archery-5'].includes(t.id));
}
