import {crowItemIconIds,crowItemIconPaths} from './crow-item-icons.mjs';

// Display metadata for explicitly tagged inventory. Grounded in the corrected
// Crows PT3 starter catalogue and standalone Inventory Cards (pp. 1, 6, 11).
const grouped = {
  weapon: ['Axe','Greataxe','Greatsword','Handaxe','Knife','Mace','Maul','Pike','Shortbow','Spear','Sword'],
  armor: ['Light armor'],
  shield: ['Shield'],
  ammunition: ['Quiver of arrows'],
  supply: ['Animal feed','Hearty ration','Ration','Chalk','Oil flask','Soap'],
  alchemy: ['Acid vial','Healing potion','Poison vial','Rage potion','Smoke bomb'],
  money: ['gc','Coin purse'],
  light: ['Lantern','Torch'],
  book: ['Lore book (Historical Lore)','Lore book (Monster Lore)','Lore book (Nature Lore)'],
  animal: ['Dog','Goat'],
  gear: ['Rope','11-foot pole','Alchemist’s tools','Alteration stone','Ball bearings','Bear trap','Blacksmith’s tools','Bucket',
    'Card deck','Chain','Compass','Cook’s utensils','Crowbar','Gluepot','Grappling hook','Holy symbol','Journal','Ladder',
    'Lockpick set','Magnifying glass','Merchant’s scales','Miner’s pick','Mirror','Musical instrument (lute)','Net',
    'Padlock','Pot','Quill and inkpot','Quill and ink pot','Shovel','Spyglass','String','Surgical kit','Tent','Whistle'],
  spellbook: ['animal form','bone capture','cacophony','create water','fire hands','fire lance','jaunt','light','minor blessing',
    'minor curse','minor healing','minor phantasm','minor ward','monster sense','repair','spark','stream','summon object',
    'take shape','teleport object','thunder'].map(spell=>'Spellbook · '+spell)
};
const byStarterKey = new Map(Object.entries(grouped).flatMap(([kind,keys])=>keys.map(key=>[key,kind])));
const types = Object.freeze({
  weapon:['Оружие','Weapon'], armor:['Броня','Armor'], shield:['Щит','Shield'],
  ammunition:['Боеприпасы','Ammo'], supply:['Расходник','Supply'], alchemy:['Алхимия','Alchemy'],
  money:['Деньги','Money'], light:['Свет','Light'], book:['Книга','Book'],
  gear:['Снаряжение','Gear'], spellbook:['Книга заклинаний','Spellbook'], wearable:['Носимый предмет','Wearable'],
  animal:['Питомец','Pet'], item:['Предмет','Item']
});
const stats = {
  Knife:{kind:'attack',modifiers: ['agility','strength'], melee:1,ranged:5,tiers:[null,2,4]},
  Shortbow:{kind:'attack',modifiers:['agility'],ranged:10,tiers:[null,2,4],hands:2},
  'Spellbook · minor healing': {kind:'cast',rank:0,expertise:'benefaction',activation:'maneuver',melee:1,usageDice:1,healing:[1,2,4],modifier:'mind'},
  'Light armor': {kind:'protection',maximumAD:5,when:'worn'},
  Shield: {kind:'protection',maximumAD:5,when:'wielded'}
};
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const aliases={'Quill and ink pot':'Quill and inkpot'};
export function crowItemView(row,ru){
  const key=row?.catalogue??row?.gear?.catalogue;
  const kind=byStarterKey.get(key);
  const known=kind||row?.card?.crowsEquipment==='armor'&&'armor'||
      row?.card?.crowsEquipment==='wearable'&&'wearable'||row?.gear?.coinPurse===true&&'money'||'item';
  const i=ru?0:1, effect=stats[key]; let short;
  if(effect?.kind==='attack'){
    const modifier=key==='Knife'?(ru?'Л/С':'A/S'):(ru?'Л':'A');
    const range=[effect.melee&&(ru?'ближ. ':'melee ')+effect.melee,effect.ranged&&(ru?'дальн. ':'range ')+effect.ranged].filter(Boolean).join(' / ');
    short=(ru?'Атака ':'Attack ')+range+' · '+effect.tiers.slice(1).map(n=>n+'+'+modifier).join(' / ');
  } else if(effect?.kind==='cast'){
    short=ru?'Чары: лечение · Р0 · 1 КИ':'Cast: healing · R0 · 1 UD';
  } else if(effect?.kind==='protection'){
    short=(ru?'Защита до ':'Protection up to ')+effect.maximumAD+' AD';
  } else if(kind==='spellbook'){
    short=ru?'Сотворить заклинание':'Cast spell';
  }
  return {kind:known,type:types[known]?.[i]??types.item[i],
    ...(kind&&{id:'crow-pt3-item-'+slug(aliases[key]??key)}),
    ...(short&&{short}),
    icon:crowItemIconIds[key]??crowItemIconIds['@custom'],
    ...(effect&&{effect:structuredClone(effect)})};
}

export const crowKnownItemKeys=Object.freeze([...byStarterKey.keys()]);
const svgNS='http://www.w3.org/2000/svg';
const frames={
  spellbook:'M2 5c4-2 7-1 10 1 3-2 6-3 10-1v15c-4-1-7-1-10 1-3-2-6-2-10-1V5Zm10 2v13',
  book:'M2 5c4-2 7-1 10 1 3-2 6-3 10-1v15c-4-1-7-1-10 1-3-2-6-2-10-1V5Zm10 2v13',
  armor:'M3 4l9-2 9 2v8c0 4-4 8-9 10-5-2-9-6-9-10V4Z',
  shield:'M3 4l9-2 9 2v8c0 4-4 8-9 10-5-2-9-6-9-10V4Z',
  weapon:'M2 12 7 3h10l5 9-5 9H7l-5-9Z'
};
export function createCrowItemIcon(view){
  const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');svg.classList.add('crow-item-icon');svg.dataset.crowItemIcon=view.icon;
  const frame=frames[view.kind];
  if(frame){const line=document.createElementNS(svgNS,'path');line.setAttribute('d',frame);line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');line.setAttribute('stroke-width','1.2');line.setAttribute('opacity','.7');svg.append(line);}
  const silhouette=document.createElementNS(svgNS,'g');
  const [dimension,paths]=crowItemIconPaths[view.icon];
  const book=view.kind==='spellbook'||view.kind==='book', inset=book?8:frame?5:3, size=book?10:24-inset*2;
  silhouette.setAttribute('transform','translate('+inset+' '+(book?8:inset)+') scale('+size/dimension+')');
  silhouette.setAttribute('fill','currentColor');
  for(const d of paths){const path=document.createElementNS(svgNS,'path');path.setAttribute('d',d);silhouette.append(path);}
  svg.append(silhouette);return svg;
}
