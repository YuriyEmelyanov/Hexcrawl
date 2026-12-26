import {miasmaEdgeCount,hasMiasma} from './crow-miasma.mjs';
import {crowConditionRoll} from './crow-test-modifiers.mjs';
import {crowOwnedTraits} from './crow-traits.mjs';
import {crowEquipment} from './crow-equipment.mjs';
import {crowSpellbookRecipe} from './crow-item-activation.mjs';
import {crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {crowWalking} from './crow-walking.mjs';
import {crowItemActivationPlan,resolveCrowItemActivation} from './crow-item-activation.mjs';
import {crowPlacement,localCrowStock} from './crow-packing.mjs';
const pair=(ru,en)=>({ru,en});
const reach=pair('Вблизи · 1 кл.','Melee · 1 sq.');
const counter=pair('Цель может контратаковать','Target may counter');
const damage=n=>pair('Урон: '+n,'Damage: '+n);
const base=n=>Number.isSafeInteger(n)&&n>=-1&&n<=99;
const make=(id,name,detail,group='maneuver',extra={})=>({id,name,detail,group,...extra});
export function crowBasicActions(card,stock,language){
 const c=card?.crow;
 if(c?.edition!=='PT3'||c.Unconscious===1)return [];
 const carried=stock.filter(r=>r.holder===card.id&&r.quantity>0&&!r.containedIn);
 const speed=crowWalking(c,id=>carried.some(r=>r.id===id),id=>carried.find(r=>r.id===id)?.gear?.width??1).speed;
 const result=[
  make('unarmed',pair('Рукопашная атака','Unarmed strike'),pair('Атака без оружия или подручным предметом; в пределах 1 клетки. I: контратака цели; II: 1 + характеристика урона; III: 2 + характеристика.','Unarmed or improvised melee attack within 1 square. I: target may counter; II: 1 + attribute damage; III: 2 + attribute.'),'quick'),
  make('grab',pair('Захват','Grab'),pair('Цель не крупнее вас, в пределах досягаемости. I: контратака; II: толкнуть на 1 или сдвинуться; III: захват.','One target of your size or smaller within reach. I: counter; II: push 1 or shift; III: grabbed.')),
  ...(c.Grabbed===1?[make('escape',pair('Вырваться из захвата','Escape grab'),pair('Только если вы захвачены. I: контратака; II: освободиться с контратакой или остаться; III: освободиться и переместиться на 1 без провоцирования.','Only while grabbed. I: counter; II: escape with counter or stay; III: escape and move 1 without provoking.')),
  make('escape-bane',pair('Вырваться: 2 захватчика','Escape: 2 grabbers'),pair('Два захватчика: −2 к тесту.','Two grabbers: −2 to test.')),
  make('escape-double-bane',pair('Вырваться: 3+ захватчика','Escape: 3+ grabbers'),pair('Три или больше захватчиков: понизить ступень, если нет рока/крита.','Three or more grabbers: reduce tier unless doom/crit.'))]:[]),
  make('knockback',pair('Оттолкнуть','Knockback'),pair('Цель не крупнее вас в пределах досягаемости. I: контратака; II: толкнуть на 1; III: на 2.','One target of your size or smaller within reach. I: counter; II: push 1; III: push 2.')),
  ...(speed>0?[...(c.Prone===1?[make('stand',pair('Встать','Stand up'),pair('Если сбит с ног и скорость не меньше 1; состояние снимается вручную.','If prone and speed is at least 1; clear the condition manually.'))]:[]),
  make('flee',pair('Бежать','Flee'),pair('Перемещение до '+speed*2+' кл.; враги получают преимущество на провоцированные атаки.','Move up to '+speed*2+' sq.; foes gain an edge on opportunity attacks.'),'action')]:[]),
  make('ready',pair('Подготовить действие','Ready'),pair('Назовите действие или манёвр и условие ведущему; при срабатывании примените реакцию до следующего хода.','Name the action/maneuver and trigger to the GM; use a reaction to execute before your next turn.'),'action'),
  make('taunt',pair('Спровоцировать','Taunt'),pair('Цель в пределах 10 кл. получает помеху на атаки не по вам до начала вашего следующего хода.','One creature within 10 squares has a bane on attacks excluding you until your next turn.'),'action')
 ];
 const {anchors,occupied}=crowPlacement(c,carried);
 const freeHand=!occupied.has('hand:1')||!occupied.has('hand:2');
 const traits=crowOwnedTraits(c),known=new Map(traits.map(t=>[t.id,t]));
 const held=carried.filter(row=>anchors.get(row.id)?.startsWith('hand:'));
 const wielded=held.map(row=>({row,weapon:crowWeaponRecipe(row.gear),equipment:crowEquipment(row.gear,row.card),spell:crowSpellbookRecipe(row.gear)}));
 const bow=wielded.some(x=>x.weapon?.ammo);
 const shield=wielded.some(x=>x.equipment?.kind==='shield'&&(x.row.gear?.defenseRemaining??x.equipment.defense??0)>0);
 const stabbing=wielded.some(x=>/-(stiletto|spear|pike|warpick)$/.test(x.weapon?.id??''));
 const slashing=wielded.some(x=>/-(knife|sword|greatsword)$/.test(x.weapon?.id??''));
 const healing=wielded.some(x=>x.spell?.id?.includes('healing')&&x.row.gear?.usageDice!==0);
 const potion=carried.some(row=>/potion/.test(row.gear?.itemId??row.gear?.catalogue?.toLowerCase()??''));
 const healingPotion=carried.some(row=>/heil|healing.*potion/.test(row.gear?.itemId??row.gear?.catalogue?.toLowerCase()??''));
 const stone=held.some(row=>/alteration.stone/.test(row.gear?.itemId??row.gear?.catalogue?.toLowerCase()??''));
 const actions=[
   ['trait-alchemy-9','action','Превратить зелье в газ','Turn potion to gas',potion],
   ['trait-alteration-6','maneuver','Изменить форму камня','Morph stone',stone],
   ['trait-alteration-8','maneuver','Ударить рогами','Strike with horns',true],
   ['trait-archery-4','maneuver','Прицелиться','Aim',bow],
   ['trait-armor-1','reaction','Защитить соседа','Intercept attack',shield],
   ['trait-armor-7','reaction','Защитить союзников','Protect allies',shield],
   ['trait-benefaction-3','reaction','Исцелить получившего урон','Respond with healing',healing],
   ['trait-leverage-10','action','Выпить лечебное зелье','Drink healing potion',healingPotion],
   ['trait-slashing-6','reaction','Перехватить удар клинком','Intercept with blade',slashing],
   ['trait-stabbing-11','maneuver','Подготовить выпад','Wind up',stabbing],
   ['trait-thievery-12','reaction','Уклониться','Tumble',!c.armorEntry],
   ['trait-armor-4','action','Бросить щит','Throw shield',shield]
 ];
 for(const [id,group,ru,en,ready] of actions){
  const trait=known.get(id);
  if(!trait||!ready)continue;
  result.push(make(id,pair(ru+' ('+trait.label.ru+')',en+' ('+trait.label.en+')'),trait.description,group,id==='trait-armor-4'?{shieldAttack:true}:{manualTrait:true}));
 }
 const unarmed=result.find(a=>a.id==='unarmed');
 const punch=freeHand&&known.get('trait-unarmed-2'),bigPunch=freeHand&&known.get('trait-unarmed-11');
 if(punch||bigPunch){
  const active=[punch,bigPunch].filter(Boolean);for(const lang of ['ru','en']){unarmed.name[lang]+=' ('+active.map(t=>t.label[lang]).join(', ')+')';unarmed.detail[lang]=active.map(t=>t.description[lang]).join(' · ');}
  unarmed.punch=Boolean(punch);unarmed.bigPunch=Boolean(bigPunch);
 }
 const bash=shield&&known.get('trait-armor-10');
 if(bash){const action=result.find(a=>a.id==='knockback');action.shieldBash=true;for(const lang of ['ru','en']){action.name[lang]+=' ('+bash.label[lang]+')';action.detail[lang]+=' · '+bash.description[lang];}}
 const push=freeHand&&known.get('trait-unarmed-3');
 if(push){const action=result.find(a=>a.id==='knockback');action.extraPush=1;for(const lang of ['ru','en']){action.name[lang]+=' ('+push.label[lang]+')';action.detail[lang]+=' · '+push.description[lang];}}

 for(const row of carried){
  if(!anchors.get(row.id)?.startsWith('hand:'))continue;
  const plan=crowItemActivationPlan(card,row,{entryId:row.id,mode:'melee'});
  if(!plan?.weapon||plan.weapon.ammo||plan.weapon.hands===2&&!(occupied.get('hand:1')?.row.id===row.id&&occupied.get('hand:2')?.row.id===row.id))continue;
  const name=pair(localCrowStock(row,true),localCrowStock(row,false));
  for(const [id,title,detail] of [
   ['counter',pair('Контратака','Counter'),pair('Только при подходящем промахе/манёвре противника против вас. Урон II без броска.','Only on an eligible triggering failure. Tier II damage, no roll.')],
   ['counter-doom',pair('Контратака (рок врага)','Counter (foe doom)'),pair('Только при роке на подходящем тесте противника. Урон III без броска.','Only on eligible foe doom. Tier III damage, no roll.')],
   ['opportunity',pair('Провоцированная атака','Opportunity attack'),pair('При выходе цели из вашей обычной досягаемости; цель не может ответить контратакой.','When target leaves your natural reach; target cannot counter.')]]){
    result.push(make(id,pair(title.ru+': '+name.ru,title.en+': '+name.en),detail,'reaction',{entryId:row.id,plan}));
  }
 }
 return result;
}
export function resolveCrowBasicAction(action,card,roll){
 const c=card.crow,id=action.id;
 if(action.shieldAttack){
  const modifier=c.strength;if(!base(modifier))return null;
  const mods=crowConditionRoll(c,{modifier,attack:true,edges:miasmaEdgeCount(c)});
  const m=mods.rollModifier,out=resolveCrowItemActivation({kind:'attack',formula:'2d10'+(m>0?'+'+m:m<0?String(m):''),modifier,weapon:{tier2:3,tier3:6},mode:'ranged',tierShift:mods.tierShift,attackBonus:mods.attackBonus},roll);
  if(!out)return null;
  return {rolls:out.rolls,tier:out.tier,doom:out.doom,critical:out.critical,
    range:pair('5 кл.','5 sq.'),effect:out.tier===1?pair('Промах','Miss'):damage(out.amount)};
 }
 if(action.manualTrait)return {rolls:[],effect:action.detail};
 if(['stand','flee','ready','taunt'].includes(id))return {rolls:[],effect:action.detail,...(id==='taunt'&&{range:pair('10 кл.','10 sq.')})};
 if(id==='counter'||id==='counter-doom'){
  const p=action.plan;return {rolls:[],effect:damage(Math.max(0,p.modifier+(id==='counter'?p.weapon.tier2:p.weapon.tier3)+(p.damageBonus??0))),range:pair(p.weapon.melee+' кл.',p.weapon.melee+' sq.')};
 }
 const modifier=id==='grab'||id==='knockback'?c.strength:Math.max(c.strength,c.agility);
 if(!base(modifier))return null;
 const martial=id==='unarmed',mods=crowConditionRoll(c,{modifier,attack:martial,melee:martial,edges:miasmaEdgeCount(c),banes:id==='escape-double-bane'?2:id==='escape-bane'?1:0});
 const mod=mods.rollModifier;
 const plan=id==='opportunity'?action.plan:{kind:'attack',formula:'2d10'+(mod>0?'+'+mod:mod<0?String(mod):''),modifier,weapon:{tier2:action.punch?2:1,tier3:action.punch?4:2},mode:'melee',
   tierShift:mods.tierShift,attackBonus:mods.attackBonus,damageBonus:action.bigPunch?Math.max(1,modifier):0};
 const resolved=resolveCrowItemActivation(plan,roll);
 if(!resolved)return null;
 const {rolls,doom,critical}=resolved;
 const tier=resolved.tier;
 let effect;
 if(id==='unarmed'||id==='opportunity')effect=tier===1?(id==='opportunity'?pair('Промах; без ответной контратаки','Miss; no counter'):pair('Промах; цель может контратаковать','Miss; target may counter')):damage(resolved.amount);
 else if(id==='grab')effect=[null,counter,pair('Толкнуть цель на 1 или выполнить сдвиг','Push target 1 or shift'),pair('Цель захвачена','Target grabbed')][tier];
 else if(id==='knockback')effect=tier===1?counter:pair('Толкнуть на '+(tier-1+(action.extraPush??0)),'Push '+(tier-1+(action.extraPush??0)));
 else if(id.startsWith('escape'))effect=[null,pair('Захватчик может контратаковать','Grabber may counter'),pair('Освободиться и подвергнуться контратаке или остаться','Choose escape with counter or stay grabbed'),pair('Освободиться; переместиться на 1 без провоцирования','Escape and move 1 without provoking')][tier];
 if(!effect)return null;
 if(action.shieldBash&&tier===3)effect=pair(effect.ru+' · Цель сбита с ног',effect.en+' · Target becomes prone');
 if(resolved.dismember)effect=pair(effect.ru+' · расчленение '+resolved.dismember,effect.en+' · dismember '+resolved.dismember);
 return {rolls,tier,doom,critical,effect,...(critical&&!['unarmed','opportunity'].includes(id)&&{extraAction:false}),...(!id.startsWith('escape')&&{range:id==='opportunity'?pair(action.plan.weapon.melee+' кл.',action.plan.weapon.melee+' sq.'):reach})};
}
