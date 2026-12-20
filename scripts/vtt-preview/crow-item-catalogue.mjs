import {crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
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
  animal:['Питомец','Pet'], item:['Предмет','Item'], magic:['Волшебный предмет','Magic item'],
  treasure:['Ценность','Treasure'], materials:['Материал','Material']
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
const starterById=new Map([...byStarterKey.keys()].filter(key=>!Object.hasOwn(aliases,key)).map(key=>['crow-pt3-item-'+slug(key),key]));
export const crowItemStarterKey=id=>starterById.get(id);
export const crowManualIcons=Object.freeze({
  'wooden-crate':['Ящик','Crate'], 'bowie-knife':['Клинок','Blade'],'round-shield':['Щит','Shield'],
  'book-cover':['Книга','Book'],'health-potion':['Флакон','Bottle'],'rope-coil':['Верёвка','Rope'],
  'lantern':['Фонарь','Lantern'],'emerald':['Самоцвет','Gem'],'shiny-purse':['Кошель','Purse']
});
export const isCrowManualIcon=id=>typeof id==='string'&&Object.hasOwn(crowManualIcons,id)&&Object.hasOwn(crowItemIconPaths,id);
const kindIcons={weapon:'broadsword',armor:'armor-vest',shield:'round-shield',spellbook:'sparkles',book:'book-cover',
  ammunition:'quiver',alchemy:'round-bottom-flask',supply:'bread',money:'shiny-purse',light:'lantern',
  wearable:'round-shield',magic:'sparkles',treasure:'emerald',materials:'wooden-crate'};

export function crowItemView(row,ru){
  const source=crowPT3BaseItemById(row?.gear?.itemId);
  const key=source?crowItemStarterKey(source.id):row?.catalogue??row?.gear?.catalogue;
  const kind=source?.kind??byStarterKey.get(key);
  const known=kind||row?.card?.crowsEquipment==='armor'&&'armor'||
      row?.card?.crowsEquipment==='wearable'&&'wearable'||row?.gear?.coinPurse===true&&'money'||'item';
  const i=ru?0:1, effect=stats[key]; let short;
  const weapon=crowWeaponRecipe(row?.gear??(key?{catalogue:key}:undefined));
  if(weapon){
    const modifier=weapon.mods.map(mod=>mod==='agility'?(ru?'Л':'A'):(ru?'С':'S')).join('/');
    const range=[weapon.melee&&(ru?'ближ. ':'melee ')+weapon.melee,weapon.ranged&&(ru?'дальн. ':'range ')+weapon.ranged].filter(Boolean).join(' / ');
    short=(ru?'Атака ':'Attack ')+range+' · '+[weapon.tier2,weapon.tier3].map(n=>n+'+'+modifier).join(' / ');
  } else if(effect?.kind==='cast'){
    short=ru?'Чары: лечение · Р0 · 1 КИ':'Cast: healing · R0 · 1 UD';
  } else if(effect?.kind==='protection'){
    short=(ru?'Защита до ':'Protection up to ')+effect.maximumAD+' AD';
  } else if(source?.brief)short=source.brief[i];
  else if(source?.attack)short=(ru?'Атака ':'Attack ')+(ru?source.attack.replace('d','к').replace('A or S','Л или С').replace('A','Л').replace('S','С'):source.attack);
  else if(kind==='spellbook'){
    short=source?(ru?'Чары · Ранг ':'Cast · Rank ')+source.rank:(ru?'Сотворить заклинание':'Cast spell');
  } else if(source?.usageDice)short=(ru?'КИ ':'UD ')+source.usageDice;
  return {kind:known,type:types[known]?.[i]??types.item[i],
    ...(source?{id:source.id}:kind?{id:'crow-pt3-item-'+slug(aliases[key]??key)}:{}),
    ...(short&&{short}),
    icon:(!source&&isCrowManualIcon(row?.gear?.iconId)?row.gear.iconId:undefined)??crowItemIconIds[key]??kindIcons[known]??crowItemIconIds['@custom'],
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
