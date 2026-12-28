import {crowPurchaseTrait} from './crow-traits.mjs';
import {crowRestBlocked} from './crow-wearables.mjs';
import {crowExpertises,crowExpertiseParts} from './crow-pt3.mjs';
// Corrected Crows PT3 Character Booklet pp. 6–7. This is eligibility and choice
// planning, not a room action: the room must supply observed XP/rest and apply
// progression once, under the same controller and save rules as the hero.
const firstThresholds = [0,100,500,1250,2250,3500,5000,8000,15000]         ;
const attributes = ['agility','mind','strength']         ;
                                           
const legalCount = (value       ) => Number.isSafeInteger(value) && value>=0;

export function crowLevelThreshold(level       )                   {
  if(!legalCount(level)||level<1)return;
  const threshold=level<10?firstThresholds[level-1]:(level-9)*30000;
  return legalCount(threshold)?threshold:undefined;
}

export function crowEarnedLevel(totalXP       )                   {
  if(!legalCount(totalXP))return;
  if(totalXP>=30000)return 9+Math.floor(totalXP/30000);
  return firstThresholds.filter(threshold=>threshold<=totalXP).length;
}

                                    
                                                       
                                               
                                                                     
  
export function planCrowLevel(input                     ){
  const level=input.appliedLevel+1;
  const threshold=crowLevelThreshold(level);
  if(!Number.isSafeInteger(input.appliedLevel)||input.appliedLevel<1||threshold===undefined||
    !legalCount(input.totalXP)||!legalCount(input.restedXP)||input.restedXP>input.totalXP)return;
  const expertises=[...new Set(input.allExpertises)].filter(id=>!input.knownExpertises.includes(id));
  const characteristicLevels=level===5||level===7||level>=9;
  const skillSetKnown=input.allExpertises.length>0;
  const counts=attributes.map(key=>input.attributes[key]);
  const completeAttributes=counts.every(score=>score!==undefined&&Number.isInteger(score)&&score>=-1&&score<=4);
  const characteristicChoices            =characteristicLevels&&completeAttributes
    ? attributes.filter(key=>input.attributes[key] <4):[];
  const convertedCharacteristic=characteristicLevels&&completeAttributes&&characteristicChoices.length===0;
  return {
    level,threshold,
    hasEnoughXP:input.totalXP>=threshold,
    afterRest:input.restedXP>=threshold,
    canApply:input.totalXP>=threshold&&input.restedXP>=threshold&&skillSetKnown&&(!characteristicLevels||completeAttributes),
    maxEffort:level>=10?5:level>=7?4:level>=4?3:2,
    maxStaminaGain:(skillSetKnown&&expertises.length===0?3:2)+(convertedCharacteristic?2:0),
    expertiseChoices:expertises,
    characteristicChoices
  };
}


export function planCrowCard(crow){
 const totalXP=crow.xp??0, level=crow.level??(totalXP<100?1:undefined);
 if(!level)return;
 const knownExpertises=[...(crow.rules?.skills??[]),
   ...crowExpertiseParts(crow.skills??'').flatMap(part=>part.entry?[part.entry.id]:[])];
 const plan=planCrowLevel({totalXP,restedXP:Math.min(totalXP,crow.restedXP??0),appliedLevel:level,
   attributes:{agility:crow.agility,mind:crow.mind,strength:crow.strength},
   knownExpertises,allExpertises:crowExpertises.map(entry=>entry.id)});
 return plan&&{...plan,canApply:plan.canApply&&Number.isSafeInteger(crow.maxStamina)&&
   crow.maxStamina+plan.maxStaminaGain<=9999};
}

export function crowProgressionChange(crow,action){
 const xp=crow.xp??0;
 if(action.op==='buy-trait')return crowPurchaseTrait(crow,action.traitId);
 if(action.op==='establish'){
   const level=action.level;
   return crow.level===undefined&&Number.isSafeInteger(level)&&level>=1&&level<=crowEarnedLevel(xp)
    ? {values:{'crow.level':level},positions:{}}:null;
 }
 if(action.op==='record-rest'){
   if(action.completed!==true||crowRestBlocked(crow))return null;
   return {values:{'crow.restedXP':xp,...(crow.level===undefined&&xp<100&&{'crow.level':1})},positions:{}};
 }
 if(action.op!=='apply'||crow.level===undefined)return null;
 const plan=planCrowCard(crow);
 if(!plan?.canApply||action.level!==plan.level)return null;
 if(plan.characteristicChoices.length?!plan.characteristicChoices.includes(action.characteristic):action.characteristic!==undefined)return null;
 if(plan.expertiseChoices.length?!plan.expertiseChoices.includes(action.expertise):action.expertise!==undefined)return null;
 const values={'crow.level':plan.level,'crow.maxStamina':crow.maxStamina+plan.maxStaminaGain,
   'crow.maxEffort':Math.max(crow.maxEffort??0,crow.effort??0,plan.maxEffort)};
 if(action.characteristic)values['crow.'+action.characteristic]=crow[action.characteristic]+1;
 const change={values,positions:{}};
 if(action.expertise){
   const label=crowExpertises.find(entry=>entry.id===action.expertise).label.en;
   values['crow.skills']=[crow.skills,label].filter(Boolean).join(', ');
   change.rules={skills:[...(crow.rules?.skills??[]),action.expertise]};
 }
 return change;
}
