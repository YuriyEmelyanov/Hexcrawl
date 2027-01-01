import {classicBasicActions} from '../scripts/vtt-preview/classic-basic-actions.mjs';
import {hirelingGuard} from '../scripts/vtt-preview/crow-hirelings.mjs';
import {crowBowRangeTraits,crowOwnedTraits} from '../scripts/vtt-preview/crow-traits.mjs';
import {crowBasicActions} from '../scripts/vtt-preview/crow-basic-combat.mjs';
import {crowWoundCount,crowWoundCapacity} from '../scripts/vtt-preview/crow-vitals.mjs';
import {crowEquipment} from '../scripts/vtt-preview/crow-equipment.mjs';
import {crowItemActivationPlan,crowSpellbookRecipe,crowSpellEffortEligible} from '../scripts/vtt-preview/crow-item-activation.mjs';
import {crowPlacement,localCrowStock} from '../scripts/vtt-preview/crow-packing.mjs';
import {crowInlineChange} from '../scripts/vtt-preview/crow-sheet-edit.mjs';
import {crowAmmoCapacity,crowAmmoId,crowWeaponRecipe} from '../scripts/vtt-preview/crow-weapon-recipes.mjs';
import {crowPT3BaseItemById} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
import {classicItemActionText} from '../scripts/vtt-preview/classic-inventory.mjs';

const or=(ru,a,b)=>ru?a:b;
function classicControls(card,holders,language) {
  const vitals=(card.classicFields??[]).flatMap(field=>field.kind==='maximum'?[{
    kind:'classic-vital', id:field.id,label:field.name,current:field.current,max:field.maximum,card
  }]:[]);
  const pack=holders.find(holder=>holder.id===card.id&&holder.kind==='pack');
  const actions=(pack?.slots??[]).flatMap(({entry})=>{
    if(entry.holder!==card.id||entry.quantity<=0)return [];
    const item=crowPT3BaseItemById(entry.definitionId);
    if(!['weapon','spellbook','alchemy','light','magic','gear','supply'].includes(item?.kind))return [];
    return [{kind:'classic-item',id:entry.id,entryId:entry.id,language,label:classicItemActionText(card.name,item,language)}];
  });
  actions.push(...classicBasicActions.map(a=>({kind:'classic-basic',heroId:card.id,basicActionId:a.id,id:'classic-basic:'+a.id,label:a.name[language],language,group:a.group})));
  return {vitals,defense:[],actions};
}

/** Uses only the already-authorized character sheet projection. This is not a
 * permission check: the existing room handlers remain authoritative. */
export function battleHeroControls(card,inventory,language,classicInventory,actionRecord) {
  if(!card||card.archived)return;
  if(classicInventory)return classicControls(card,classicInventory,language);
  const crow=card.crow;
  if(crow?.edition!=='PT3')return;
  const ru=language==='ru';
  const carried=inventory.filter(row=>row.holder===card.id&&row.quantity>0&&!row.containedIn);
  const {anchors}=crowPlacement(crow,carried);
  const stamina=Number.isSafeInteger(crow.stamina)&&Number.isSafeInteger(crow.maxStamina)?{
    kind:'crow-stamina',id:card.id,label:or(ru,'Выносливость','Stamina'),current:crow.stamina,max:crow.maxStamina,card
  }:undefined;
  const defense=carried.flatMap(row=>{
    const protection=crowEquipment(row.gear,row.card);
    if(!Number.isSafeInteger(protection?.defense)||row.quantity!==1||
      !(protection.kind==='shield'&&anchors.get(row.id)?.startsWith('hand:')||
        protection.kind==='armor'&&crow.armorEntry===row.id&&anchors.get(row.id)?.startsWith('pack:')))return [];
    return [{kind:'crow-defense',id:row.id,entryId:row.id,label:localCrowStock(row,ru),
      current:row.gear?.defenseRemaining??protection.defense,max:protection.defense}];
  });
  const extraGuard=hirelingGuard(crow,carried);
  if(extraGuard)defense.push({kind:'crow-hireling-defense',id:card.id+':guard',label:or(ru,'Защита оружия','Weapon defense'),current:extraGuard.current,max:extraGuard.max,card});
  const actions=(!actionRecord?.pendingId?carried:[]).flatMap(row=>{
    if(!anchors.get(row.id)?.startsWith('hand:'))return [];
    const weapon=crowWeaponRecipe(row.gear),spell=crowSpellbookRecipe(row.gear);
    if(!weapon&&!spell)return [];
    const modes=weapon?['melee','ranged'].filter(mode=>weapon[mode]):[undefined];
    return modes.map(mode=>{
      const choice={entryId:row.id,...(mode&&{mode}),...(weapon?.reload&&{reloaded:true})};
      const name=localCrowStock(row,ru);
      const use=spell?or(ru,'Применить','Cast'):weapon.reload?or(ru,'Заряжен: атака','Loaded: attack'):or(ru,'Атака','Attack');
      const qualifier=modes.length>1?' · '+(mode==='ranged'?or(ru,'дальняя','ranged'):or(ru,'вблизи','melee')):'';
      const traits=crowBowRangeTraits(crow,weapon,mode);
      const heal=spell?.id==='crow-pt3-item-spellbook-minor-healing'?crowOwnedTraits(crow).find(t=>t.id==='trait-benefaction-2'):undefined;
      const actionPlan=crowItemActivationPlan(card,row,choice);
      const reach=weapon&&Number.isSafeInteger(weapon[mode])?' · '+((actionPlan?.hirelingRange??weapon[mode])+2*traits.length)+' '+or(ru,'кл.','sq.')+(traits.length?' ('+traits.map(t=>t.label[ru?'ru':'en']).join(', ')+')':''):heal?' ('+heal.label[ru?'ru':'en']+')':'';
      const hasAmmo=!weapon?.ammo||carried.some(item=>anchors.get(item.id)?.startsWith('belt:')&&
        crowAmmoId(item.gear)===weapon.ammo&&(item.gear.ammoRemaining??crowAmmoCapacity(item.gear))>0);
      const block=!hasAmmo?'ammo':spell&&row.gear?.usageDice===0?'depleted':!actionPlan?'unconfigured':undefined;
      return {kind:'crow-item',id:row.id+':'+(mode??'cast'),heroId:card.id,...choice,label:use+': '+name+qualifier+reach,...(spell&&crowSpellEffortEligible(crow,spell)&&{castingChoice:true}),...(block&&{block})};
    });
  });
  if(actionRecord?.pendingId){
    const tier=actionRecord.activation.tier,pendingId=actionRecord.pendingId;
    if(actionRecord.canEffort)actions.push({kind:'crow-cast-decision',id:'cast:effort',heroId:card.id,pendingId,effort:true,label:or(ru,'Усилие −1 · ступень ','Effort −1 · tier ')+(tier+1)});
    actions.push({kind:'crow-cast-decision',id:'cast:keep',heroId:card.id,pendingId,effort:false,allowUnconscious:true,label:or(ru,'Оставить ступень ','Keep tier ')+tier});
  }
  actions.push(...crowBasicActions(card,inventory,language).map(a=>({kind:'crow-combat',id:'base:'+a.id+':'+(a.entryId??''),heroId:card.id,actionId:a.id,entryId:a.entryId,label:a.name[language==='ru'?'ru':'en'],detail:a.detail[language==='ru'?'ru':'en'],group:a.group})));
  return {stamina,defense,wounds:{current:crowWoundCount(crow),max:crowWoundCapacity},vitals:[],actions};
}

/** Same endpoints, envelopes and revision scopes as the character sheet. */
export function battleHeroCommand(control,value,{master,revision,battleSceneId,battleSceneStatus,requestId=crypto.randomUUID()}) {
  if(!control||control.block||!Number.isSafeInteger(revision)||revision<0)return;
  const envelope={revision,requestId};
  const scene=battleSceneId===undefined?{}:{battleSceneId,battleSceneStatus};
  if(control.kind==='crow-combat')return {kind:'crow-combat-action',...envelope,...scene,id:control.heroId,actionId:control.actionId,...(control.entryId&&{entryId:control.entryId})};
  if(control.kind==='crow-cast-decision')return {kind:'crow-activate-item',...envelope,...scene,id:control.heroId,pendingId:control.pendingId,effort:control.effort};
  if(control.kind==='crow-item')return {kind:'crow-activate-item',...envelope,...scene,id:control.heroId,entryId:control.entryId,
    ...(control.mode&&{mode:control.mode}),...(control.reloaded&&{reloaded:true})};
  if(control.kind==='classic-basic')return {kind:'classic-use-item',...envelope,...scene,heroId:control.heroId,basicActionId:control.basicActionId,language:control.language};
  if(control.kind==='classic-item')return {kind:'classic-use-item',...envelope,...scene,entryId:control.entryId,language:control.language};
  if(!Number.isFinite(value)||value===control.current)return;
  const kind=master?'edit-hero':'edit-assigned-hero';
  if(control.kind==='classic-vital') {
    const {card}=control;
    const classicFields=card.classicFields.map(field=>field.id===control.id&&field.kind==='maximum'?{...field,current:value}:field);
    return {kind,revision,id:card.id,cardRevision:card.revision,card:{name:card.name,description:card.description,classicFields}};
  }
  if(!Number.isSafeInteger(value)||value<0||value>control.max)return;
  if(control.kind==='crow-defense')return {kind:'inventory-set-defense',...envelope,entryId:control.entryId,remaining:value};
  if(control.kind==='crow-stamina'||control.kind==='crow-hireling-defense'){
    const {card}=control;
    return {kind,...envelope,id:card.id,cardRevision:card.revision,crowChange:crowInlineChange(card,card.crow,control.kind==='crow-stamina'?'crow.stamina':'crow.ad',value)};
  }
}

export function battleHeroQuick(card,inventory,language,classicInventory,{master,revision,battleSceneId,battleSceneStatus,send,actionRecord}){
  const controls=battleHeroControls(card,inventory,language,classicInventory,actionRecord);
  if(!controls)return;
  async function submit(control,value){
    const command=battleHeroCommand(control,value,{master,revision,battleSceneId,battleSceneStatus});
    return command&&await send(command);
  }
  const field=({label,current,max,id,...details})=>({id,label,current,max,save:value=>submit({id,current,max,...details},value)});
  return {stamina:controls.stamina&&field(controls.stamina),defense:controls.defense.map(field),wounds:controls.wounds,vitals:controls.vitals.map(field),
    actions:controls.actions.map(control=>({id:control.id,label:control.label,block:control.block,group:control.group,detail:control.detail,castingChoice:control.castingChoice,castDecision:control.kind==='crow-cast-decision',allowUnconscious:control.allowUnconscious,run:()=>submit(control)}))};
}
