// Corrected Crows PT3 Character Booklet pp. 6–7. This is eligibility and choice
// planning, not a room action: the room must supply observed XP/rest and apply
// progression once, under the same controller and save rules as the hero.
const firstThresholds = [0,100,500,1250,2250,3500,5000,8000,15000] as const;
const attributes = ['agility','mind','strength'] as const;
type Attribute = typeof attributes[number];
const legalCount = (value:number) => Number.isSafeInteger(value) && value>=0;

export function crowLevelThreshold(level:number): number|undefined {
  if(!legalCount(level)||level<1)return;
  const threshold=level<10?firstThresholds[level-1]:(level-9)*30000;
  return legalCount(threshold)?threshold:undefined;
}

export function crowEarnedLevel(totalXP:number): number|undefined {
  if(!legalCount(totalXP))return;
  if(totalXP>=30000)return 9+Math.floor(totalXP/30000);
  return firstThresholds.filter(threshold=>threshold<=totalXP).length;
}

export type CrowProgressionInput = {
  totalXP:number; restedXP:number; appliedLevel:number;
  attributes:Partial<Record<Attribute,number>>;
  knownExpertises:readonly string[]; allExpertises:readonly string[];
};
export function planCrowLevel(input:CrowProgressionInput){
  const level=input.appliedLevel+1;
  const threshold=crowLevelThreshold(level);
  if(!Number.isSafeInteger(input.appliedLevel)||input.appliedLevel<1||threshold===undefined||
    !legalCount(input.totalXP)||!legalCount(input.restedXP)||input.restedXP>input.totalXP)return;
  const expertises=[...new Set(input.allExpertises)].filter(id=>!input.knownExpertises.includes(id));
  const characteristicLevels=level===5||level===7||level>=9;
  const skillSetKnown=input.allExpertises.length>0;
  const counts=attributes.map(key=>input.attributes[key]);
  const completeAttributes=counts.every(score=>score!==undefined&&Number.isInteger(score)&&score>=-1&&score<=4);
  const characteristicChoices:Attribute[]=characteristicLevels&&completeAttributes
    ? attributes.filter(key=>input.attributes[key]!<4):[];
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
