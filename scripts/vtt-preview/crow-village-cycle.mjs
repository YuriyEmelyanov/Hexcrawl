import {appendCrowRestEvent} from './crow-rest-chat.mjs';

// Crows PT3 Character Booklet: Village Cycle, Prosperity and Village Events.
// This table is a concise bilingual GM prompt, not an automatic narrative or
// a fictitious stock/construction ledger. The roll is retained once in history.
const events={
 '-9':['Набег чудовищ: уничтожено одно учреждение. Мастер определяет цель и последствия.','Monster raid destroys one institution. GM determines the target and consequences.'],
 '-8':['Набег чудовищ: два учреждения теряют по уровню; если оба были первого уровня, одно уничтожено.','Monster raid damages two institutions by one level; if both were level 1, one is destroyed.'],
 '-7':['Разбойники разоряют учреждение: −1 уровень, либо уничтожение при первом уровне.','Bandit raid reduces an institution by one level, destroying it if already at level 1.'],
 '-6':['Нападение на деревню: −1 процветание; при −10 мастер определяет уничтоженное учреждение.','Attack on the village: −1 prosperity; at −10 the GM determines a destroyed institution.'],
 '-5':['Жители винят воронов в нашествии и прекращают торговлю с ними до основания нового учреждения.','Villagers blame the crows for the raid and suspend trade with them until a new institution is founded.'],
 '-4':['Разграблено жилище героя: потеря одного немагического предмета.','A hero’s quarters are vandalized and one mundane item is lost.'],
 '-3':['Спад торговли: −5 п.п. к цене продажи до конца цикла.','Recession: sale percentages decrease by 5 points until cycle end.'],
 '-2':['Убит управляющий учреждения; оно закрывается на цикл.','An institution loses its steward and closes for the cycle.'],
 '-1':['Разгром ремесленного учреждения: на цикл прекращаются изготовление и продажа инструментов и материалов.','An artisan institution is vandalized; crafting and tool/material sales stop for the cycle.'],
 '0':['Ограбление торговца: временно −3 уровня, при нуле учреждение закрыто.','A merchant suffers a robbery: −3 temporary levels, closing if reduced to zero.'],
 '1':['Убит знакомый героя; преступник бежал. Найти виновника — повод для приключения.','A hero’s connection is murdered and the culprit flees, prompting an adventure.'],
 '2':['Сильное чудовище мешает поставкам; если к концу цикла оно не устранено, торговцы прекращают продажи.','A powerful monster disrupts supplies; unresolved by cycle end, merchants cease selling.'],
 '3':['Кражи в торговом учреждении: временно −1 уровень, закрытие при нуле.','Repeated thefts reduce a merchant by one temporary level, closing it at zero.'],
 '4':['Охрана просит проверить путников: шанс 50%, что они затронуты миазмой.','Guards ask the crows to investigate travelers; 50% chance they are Miasma-touched.'],
 '5':['Управляющий просит заём 1 000 зм; последствия зависят от предоставления денег и роста процветания к концу цикла.','A steward requests a 1,000 gc loan; the outcome depends on funding and prosperity growth by cycle end.'],
 '6':['У торговца нехватка товаров: 30% шанс отсутствия нужной вещи до конца цикла.','A merchant has a 30% chance of lacking a requested item until cycle end.'],
 '7':['Нехватка товаров, как выше; торговец покупает вещи на 5 п.п. дороже.','Same stock shortage; the merchant buys goods at a 5-point higher sale percentage.'],
 '8':['Путник предлагает крупное сокровище за редкую находку из ближайшего подземелья; уезжает в конце цикла.','A traveler offers a major treasure for a rare find from a nearby dungeon; they depart at cycle end.'],
 '9':['У торговца излишек: временно +1 уровень до конца цикла.','A merchant has excess stock, operating one level higher for the cycle.'],
 '10':['Благодарные жители выдадут каждому герою 6 рационов при следующей вылазке.','Grateful villagers supply each hero with six rations on the next departure.'],
 '11':['У торговца излишек: временно +2 уровня до конца цикла.','A merchant has excess stock, operating two levels higher for the cycle.'],
 '12':['Торговец предоставляет каждому герою кредит 100 зм до конца цикла.','A merchant grants each hero 100 gc credit until cycle end.'],
 '13':['Ремесленник нанимает работников: два броска изготовления в день в течение цикла.','An artisan hires help, making two crafting rolls daily for the cycle.'],
 '14':['Жители собирают деньги: каждому герою положено лечебное зелье.','Villagers collect money for one healing potion per hero.'],
 '15':['Экономический подъём: +5 п.п. к цене продажи товаров учреждениям.','Economic boom: sale percentages increase by 5 points.'],
 '16':['Торговый праздник: все торговые учреждения временно работают на уровень выше до конца цикла.','Merchant festival: every merchant institution operates one level higher for the cycle.'],
 '17':['Благополучный цикл: +1 процветание; если уже 10, +10 п.п. к цене продажи на следующий цикл.','Prosperous cycle: +1 prosperity; at 10, sale percentages gain 10 points for the next cycle.'],
 '18':['Торговец предоставляет каждому герою кредит 500 зм до конца цикла.','A merchant grants each hero 500 gc credit until cycle end.'],
 '19':['Доходное учреждение ниже 5-го уровня повышает уровень на один; мастер определяет доступное учреждение.','A profitable institution below level 5 gains one level; GM determines the eligible institution.'],
 '20':['Жители основывают предложенное героями учреждение; если все основаны, повышается одно из существующих.','Villagers fund an institution suggested by the heroes; if all are founded, one existing institution is upgraded.']
};
export const villageCycleGrowthValues=['already','none','spending'];
const clamp=n=>Math.min(10,Math.max(-10,n));
export function crowVillageCycleHome(room){
 if(room.state?.mapMode!=='crows')return undefined;
 const homes=Object.entries(room.authorSave?.map?.crowsSettlements?.byPoi??{}).filter(([,v])=>v?.home===true);
 if(homes.length!==1)return undefined;
 const [owner,village]=homes[0];
 if(!Number.isInteger(village.prosperity)||village.prosperity< -10||village.prosperity>10||!Array.isArray(village.buildings))return undefined;
 return {owner,village};
}
export function villageCycleEvent(event){const pair=events[String(event)];return pair?{ru:pair[0],en:pair[1]}:undefined;}
export function resolveCrowVillageCycle(room,growth,day,random=Math.random){
 const home=crowVillageCycleHome(room);
 if(!home||!villageCycleGrowthValues.includes(growth)||!Number.isSafeInteger(day))return null;
 const previous=home.village.prosperity;
 const prosperity=clamp(previous+(growth==='none'?-1:growth==='spending'?1:0));
 const value=random();if(!Number.isFinite(value)||value<0||value>=1)return null;
 const die=1+Math.floor(value*10),event=die+prosperity,detail=villageCycleEvent(event);
 if(!detail)return null;
 // Unambiguous numerical effects can be applied directly. Destruction,
 // temporary services/stock, grants and NPC events remain GM adjudications.
 const resultProsperity=clamp(prosperity+(event===17?1:event===-6?-1:0));
 const result={home:home.owner,day,growth,previous,prosperity,die,event,detail,resultProsperity};
 let next=room;
 if(resultProsperity!==previous){
  const map=room.authorSave.map,layer=map.crowsSettlements;
  next={...room,authorSave:{...room.authorSave,map:{...map,crowsSettlements:{...layer,byPoi:{...layer.byPoi,[home.owner]:{...home.village,prosperity:resultProsperity}}}}}};
 }
 const delta=`${previous} → ${prosperity}${prosperity!==resultProsperity?' → '+resultProsperity:''}`;
 next=appendCrowRestEvent(next,{kind:'roll',visibility:'gm',text:{ru:`Цикл домашней деревни · процветание ${delta} · событие ${event}: ${detail.ru}`,en:`Home village cycle · prosperity ${delta} · event ${event}: ${detail.en}`},rolls:[{formula:'1d10'+(prosperity>0?'+'+prosperity:prosperity<0?String(prosperity):''),faces:[die],total:event}]});
 return {room:next,result};
}
