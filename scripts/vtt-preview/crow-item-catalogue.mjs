import {crowOsrItemArt} from './crow-osr-item-art.mjs';
import {crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {crowItemIconIds,crowItemIconPaths,crowPT3OriginalIcon,crowPT3SpellVariant} from './crow-item-icons.mjs';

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
  wearable:'magic-ring',magic:'misc-magic',treasure:'emerald',materials:'wooden-crate'};

export function crowItemView(row,ru){
  const progress=row?.gear?.craft;
  if(progress)return {kind:'placeholder',type:ru?'Незавершённое изделие':'Unfinished item',id:'crow-pt3-item-unfinished-craftable-item',icon:'wooden-crate',short:(ru?'Очки ремесла: ':'Crafting points: ')+progress.points};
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
    icon:crowPT3SpellVariant(source?.id??(key?'crow-pt3-item-'+slug(key):undefined))??crowItemIconIds[key]??crowPT3OriginalIcon(source?.artId??source?.id)??kindIcons[known]??(!source&&!kind&&isCrowManualIcon(row?.gear?.iconId)?row.gear.iconId:undefined)??crowItemIconIds['@custom'],
    ...(effect&&{effect:structuredClone(effect)})};
}

export const crowKnownItemKeys=Object.freeze([...byStarterKey.keys()]);
const svgNS='http://www.w3.org/2000/svg';
// Shared, non-rules artwork; only bundled canonical IDs and explicitly mapped
// legacy/custom glyphs can address files. Item names and saved URLs cannot.
const legacyRasterIds = new Set([
  'crow-pt3-item-gc', 'crow-pt3-item-lore-book-historical-lore',
  'crow-pt3-item-lore-book-monster-lore', 'crow-pt3-item-lore-book-nature-lore',
  'crow-pt3-item-dog', 'crow-pt3-item-goat', 'crow-pt3-item-musical-instrument-lute',
  'manual-crate'
]);
const manualRasterIds = Object.freeze({
  'wooden-crate':'manual-crate', 'bowie-knife':'crow-pt3-item-knife',
  'round-shield':'crow-pt3-item-shield', 'book-cover':'crow-pt3-item-journal',
  'health-potion':'crow-pt3-item-healing-potion', 'rope-coil':'crow-pt3-item-rope',
  'lantern':'crow-pt3-item-lantern', 'emerald':'crow-pt3-item-gem',
  'shiny-purse':'crow-pt3-item-coin-purse'
});
const genericRasterIds = Object.freeze({
  weapon:'crow-pt3-item-sword', armor:'crow-pt3-item-medium-armor',
  shield:'crow-pt3-item-shield', ammunition:'crow-pt3-item-quiver-of-arrows',
  supply:'crow-pt3-item-ration', alchemy:'crow-pt3-item-healing-potion',
  money:'crow-pt3-item-coin-purse', light:'crow-pt3-item-torch',
  book:'crow-pt3-item-journal', gear:'crow-pt3-item-rope',
  spellbook:'crow-pt3-item-spellbook-minor-healing', wearable:'crow-pt3-item-life-ring',
  animal:'crow-pt3-item-dog', magic:'crow-pt3-item-alteration-stone',
  treasure:'crow-pt3-item-gem', materials:'crow-pt3-item-crafting-material-log',
  placeholder:'crow-pt3-item-unidentified-item'
});
export function isCrowRasterArtId(id){
  return typeof id==='string' && (legacyRasterIds.has(id) || Boolean(crowPT3BaseItemById(id)&&!crowPT3BaseItemById(id).artId));
}
export function crowItemArtSource(view){
  const id=crowPT3BaseItemById(view?.id)?.artId??view?.id;
  const manual=Object.hasOwn(manualRasterIds,view?.icon)?manualRasterIds[view.icon]:undefined;
  const generic=Object.hasOwn(genericRasterIds,view?.kind)?genericRasterIds[view.kind]:undefined;
  const selected=isCrowRasterArtId(id)?id:(manual??generic??'manual-crate');
  return '/crows/items/'+(isCrowRasterArtId(selected)?selected:'manual-crate')+'.webp';
}
export function createCrowItemIcon(view){
  const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 48 48');
  svg.setAttribute('aria-hidden','true');svg.classList.add('crow-item-icon');svg.dataset.crowItemIcon=view.icon;
  svg.dataset.crowGlyphKind=view.id==='crow-pt3-item-journal'?'book':view.kind;
  const image=document.createElementNS(svgNS,'image');
  image.setAttribute('width','48');image.setAttribute('height','48');
  image.setAttribute('preserveAspectRatio','xMidYMid meet');
  const source=crowItemArtSource(view);
  image.addEventListener('error',()=>{
    // Preserve the established readable glyph if an artwork download fails.
    const path=document.createElementNS(svgNS,'path');
    path.setAttribute('d',crowOsrItemArt(view));path.setAttribute('fill','currentColor');
    path.setAttribute('fill-rule','evenodd');image.replaceWith(path);
  },{once:true});
  svg.append(image);image.setAttribute('href',source);
  return svg;
}
