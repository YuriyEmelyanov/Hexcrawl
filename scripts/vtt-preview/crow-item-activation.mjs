const keys = Object.freeze({Knife:'attack','Spellbook · minor healing':'heal'});
const base = n => Number.isSafeInteger(n) && n >= -1 && n <= 99;
export function crowItemActivationPlan(hero, row, choice) {
  const crow=hero?.crow;
  if(crow?.edition!=='PT3'||!choice||!row?.id||row.id!==choice.entryId||row.holder!==hero.id||row.containedIn||
    !(row.quantity>0)||![crow.handEntry1,crow.handEntry2].includes(row.id)) return null;
  const key=row.gear?.catalogue;
  if(!Object.hasOwn(keys,key))return null;
  const kind=keys[key];
  const stat=kind==='attack'?choice.stat:'mind';
  if(kind==='attack'&&(!['melee','ranged'].includes(choice.mode)||!['agility','strength'].includes(stat)))return null;
  const modifier=crow[stat];
  if(!base(modifier))return null;
  const usageDice=kind==='heal'?(row.gear?.usageDice??1):undefined;
  if(kind==='heal'&&usageDice!==1)return null;
  const formula='2d10'+(modifier>0?'+'+modifier:modifier<0?String(modifier):'');
  return {kind,formula,key,mode:choice.mode,modifier,...(usageDice&&{usageDice})};
}

export function resolveCrowItemActivation(plan, roll, target='self'){
  const rolled=plan&&roll(plan.formula);
  const faces=rolled?.groups?.[0]?.faces;
  if(!Array.isArray(faces)||faces.length!==2)return null;
  const raw=faces.reduce((a,b)=>a+b,0);
  const doom=raw<=3,critical=raw>=19;
  const tier=doom?1:critical?3:rolled.total<=11?1:rolled.total<=16?2:3;
  const rolls=[rolled];
  if(plan.kind==='attack') return {rolls,tier,critical,doom,effect:tier===1?'miss':'damage',
    ...(tier>1&&{amount:Math.max(0,[0,0,2,4][tier]+plan.modifier)}),mode:plan.mode};
  if(plan.kind!=='heal')return null;
  let backlash=doom;
  if(tier===1&&!doom) {
    const chaos=roll('1d10');rolls.push(chaos);backlash=chaos.total>=8;
  }
  if(backlash)rolls.push(roll('1d100'));
  let remainingUsageDice=plan.usageDice;
  if(!critical) {
    const usage=roll('1d6');rolls.push(usage);remainingUsageDice=usage.total<=2?0:1;
  }
  return {rolls,tier,critical,doom,effect:backlash?'backlash':'healing',
    ...(!backlash&&{amount:[0,1,2,4][tier]+plan.modifier,target}),remainingUsageDice};
}
