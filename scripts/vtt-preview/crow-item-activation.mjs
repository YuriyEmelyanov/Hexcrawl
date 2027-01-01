import {hasMiasma,miasmaEdgeCount} from './crow-miasma.mjs';
import {hirelingAttack} from './crow-hirelings.mjs';
import {crowConditionRoll,crowAdjustedTier} from './crow-test-modifiers.mjs';
import {crowOwnedTraits} from './crow-traits.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {crowExpertise,crowExpertiseParts} from './crow-pt3.mjs';
const bookKey='Spellbook · minor healing';
export const minorHealingBookId='crow-pt3-item-spellbook-minor-healing';
export function crowSpellbookRecipe(gear){
  const legacy=gear?.catalogue;
  const id=gear?.itemId??(typeof legacy==='string'&&legacy.startsWith('Spellbook · ')?'crow-pt3-item-spellbook-'+
    legacy.slice('Spellbook · '.length).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''):undefined);
  const source=crowPT3BaseItemById(id);
  return source?.kind==='spellbook'&&source.usageDice===1&&source.stack===1&&gear.stack===1&&
    [0,1,2,3,4,5].includes(source.rank)&&['Act','Man','Attk'].includes(source.timing)?source:undefined;
}

export function crowSpellEffortEligible(crow,spell){
  const school=spell?.school?.toLowerCase();
  return !!school&&(crow?.restEffort===1||Number.isSafeInteger(crow?.effort)&&crow.effort>0)&&[...(crow.rules?.skills??[]),...crowExpertiseParts(crow.skills??'').flatMap(p=>p.entry?[p.entry.id]:[])].some(id=>crowExpertise(id)?.id===school);
}
const base = n => Number.isSafeInteger(n) && n >= -1 && n <= 99;
export function crowItemActivationPlan(hero, row, choice) {
  const crow=hero?.crow;
  if(crow?.edition!=='PT3'||crow.Unconscious===1||!choice||!row?.id||row.id!==choice.entryId||row.holder!==hero.id||row.containedIn||
    !(row.quantity>0)||![crow.handEntry1,crow.handEntry2].includes(row.id)) return null;
  let weapon=crowWeaponRecipe(row.gear);
  const spell=crowSpellbookRecipe(row.gear);
  if(!weapon&&!spell)return null;
  const kind=weapon?'attack':spell.id===minorHealingBookId?'heal':'cast';
  if(spell&&[choice.stat,choice.mode,choice.reloaded].some(value=>value!==undefined))return null;
  if(weapon&&(!['melee','ranged'].includes(choice.mode)||!weapon[choice.mode]||
    (choice.stat!==undefined&&!weapon.mods.includes(choice.stat))||
    (weapon.reload?choice.reloaded!==true:choice.reloaded!==undefined)))return null;
  // Recipe order breaks ties; an old client's stat hint cannot choose a lower
  // modifier or introduce a stat that is unavailable to this item.
  let stat=weapon?undefined:'mind';
  for(const candidate of weapon?.mods??[]) {
    if(base(crow[candidate])&&(stat===undefined||crow[candidate]>crow[stat]))stat=candidate;
  }
  let modifier=crow[stat];
  if(!base(modifier))return null;
  const hired=weapon&&crow.hirelingProfile&&hirelingAttack(crow.hirelingProfile,weapon.id.replace(/^crow-pt3-item-/,''),choice.mode);
  if(hired){
    const original=hired.profile.stats[stat];
    modifier=hired.action.modifier+(Number.isInteger(original)?modifier-original:0);
    weapon={...weapon,[choice.mode]:hired.range,tier2:hired.action.tier2.amount-hired.action.modifier,
      tier3:hired.action.tier3.amount-hired.action.modifier};
  }
  const usageDice=spell?(row.gear?.usageDice??1):undefined;
  if(spell&&usageDice!==1)return null;
  const known=new Set(crowOwnedTraits(crow).map(t=>t.id));
  const crossbow=weapon?.id==='crow-pt3-item-crossbow';
  const modifiers=crowConditionRoll(crow,{attack:kind==='attack'||spell?.timing==='Attk',melee:choice.mode==='melee',modifier,
    edges:Number(crossbow&&crow.Prone===1&&known.has('trait-archery-3'))+miasmaEdgeCount(crow)});
  const m=modifiers.rollModifier;
  const formula='2d10'+(m>0?'+'+m:m<0?String(m):'');
  return {kind,formula,...(weapon&&hasMiasma(crow,6)&&{damageBonus:1}),...(hired&&{hirelingRange:hired.range}),...(modifiers.tierShift&&{tierShift:modifiers.tierShift}),...(modifiers.attackBonus&&{attackBonus:modifiers.attackBonus}),key:weapon?(weapon.en==='Knife'?'Knife':weapon.id):kind==='heal'?bookKey:spell.id,weapon,spell,mode:choice.mode,stat,modifier,...(usageDice&&{usageDice})};
}

export function resolveCrowItemActivation(plan, roll, target='self'){
  const rolled=plan&&roll(plan.formula);
  const faces=rolled?.groups?.[0]?.faces;
  if(!Array.isArray(faces)||faces.length!==2)return null;
  const {doom,critical,tier}=crowAdjustedTier(rolled,plan.tierShift??0);
  const rolls=[rolled];
  if(plan.kind==='attack') return {rolls,tier,critical,doom,effect:tier===1?'miss':'damage',
    ...(tier>1&&{amount:Math.max(0,(tier===2?plan.weapon.tier2:plan.weapon.tier3)+plan.modifier+(plan.attackBonus??0)+ (plan.damageBonus??0))*
      (critical&&plan.weapon.quality==='brutal'?2:1)}),
    ...(critical&&plan.weapon.quality==='dismember'&&{dismember:(rolls.push(roll('1d6')),rolls.at(-1).total)}),mode:plan.mode};
  if(!plan.spell)return null;
  return resolveCrowSpellOutcome(plan,rolled,roll,{tier,doom,critical,target});
}

// The casting test happened once. A pending expertise decision may supply its
// recorded usage die; chaos and effect depend on the chosen final tier.
export function resolveCrowSpellOutcome(plan,rolled,roll,{tier,doom=false,critical=false,target='self',usageRoll}={}){
  if(!plan?.spell||![1,2,3].includes(tier))return null;
  const rolls=[rolled];
  const add=plan.spell.rank?'+'+plan.spell.rank:'';
  let backlash=doom;
  if(tier===1&&!doom) {
    const chaos=roll('1d10'+add);rolls.push(chaos);backlash=chaos.total>=8;
  }
  if(backlash)rolls.push(roll('1d100'+add));
  let remainingUsageDice=plan.usageDice;
  if(!critical) {
    const usage=usageRoll??roll('1d6');rolls.push(usage);remainingUsageDice=usage.total<=2?0:1;
  }
  return {rolls,tier,critical,doom,effect:backlash?'backlash':plan.kind==='heal'?'healing':
    plan.spell.timing==='Attk'&&tier===1?'spell-miss':'cast',
    ...(!backlash&&plan.kind==='heal'&&{amount:[0,1,2,4][tier]+plan.modifier,target}),remainingUsageDice};
}
