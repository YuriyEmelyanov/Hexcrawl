// Preserve the printed source and localize its spatial wording without inventing target distances.
export function crowOpponentRange(value){
  if(typeof value!=='string'||!value.trim()||value.length>120)return undefined;
  const en=value.trim();
  const ru=en.replace(/3 Cube w 10/i,'куб 3 в пределах 10 кл.')
    .replace(/3-square area within 1/i,'область 3 кл. в пределах 1 кл.')
    .replace(/melee\s+(\d+)/gi,'ближняя $1 кл.')
    .replace(/ranged\s+(\d+)/gi,'дальняя $1 кл.')
    .replace(/ranged unlimited/gi,'дальняя без ограничения')
    .replace(/up to (\d+) targets/gi,'до $1 целей')
    .replace(/(\d+) (?:targets|tar)\b/gi,'$1 цели');
  return {en,ru};
}
export function battleOpponentActionText(event,rolls,language,formatRoll){
  const ru=language==='ru';
  const localized=p=>p[ru?'ru':'en'];
  const fortune=event.doom?(ru?'Рок':'Doom'):event.critical?(event.extraAction===false?(ru?'Крит':'Crit'):(ru?'Крит: ещё одно действие':'Crit: one extra action')):'';
  return [`${localized(event.actor)}: ${localized(event.action)}`,localized(event.effect),
    event.range&&`${ru?'Дальность':'Range'}: ${localized(event.range)}`,
    event.tier&&`${ru?'Ступень':'Tier'} ${event.tier}`,fortune,
    ...rolls.map(formatRoll)].filter(Boolean).join(' · ');
}
