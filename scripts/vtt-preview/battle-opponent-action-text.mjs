export function battleOpponentActionText(event,rolls,language,formatRoll){
  const ru=language==='ru';
  const localized=p=>p[ru?'ru':'en'];
  const fortune=event.doom?(ru?'Рок':'Doom'):event.critical?(event.extraAction===false?(ru?'Крит':'Crit'):(ru?'Крит: ещё одно действие':'Crit: one extra action')):'';
  return [`${localized(event.actor)}: ${localized(event.action)}`,localized(event.effect),
    event.tier&&`${ru?'Ступень':'Tier'} ${event.tier}`,fortune,
    ...rolls.map(formatRoll)].filter(Boolean).join(' · ');
}
