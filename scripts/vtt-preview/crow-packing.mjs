import {crowCraftRecipe} from './crow-crafting-recipes.mjs';
import {crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
export const crowGroups = {pack:10,belt:4,hand:2};
const groupPrefix = {pack:'slotEntry',belt:'beltEntry',hand:'handEntry'};
const placePattern = /^(pack|belt|hand):(\d+)$/;
const fields = Object.keys(crowGroups).flatMap(zone =>
  Array.from({length:crowGroups[zone]},(_,i) => [zone+':'+(i+1),groupPrefix[zone]+(i+1)]));
export const crowPlaces = fields.map(([place]) => place);
const placeFields = new Map(fields);
export const crowCarryField = /^(slotEntry(10|[1-9])|beltEntry[1-4]|handEntry[1-2])$/;
export const crowPlaceField = place => placeFields.get(place);

export function crowFootprint(place,row) {
  const match = placePattern.exec(place);
  if (!match || !placeFields.has(place)) return [];
  const [,zone,key] = match;
  const start = Number(key);
  const width = (zone==='hand'&&crowWeaponRecipe(row?.gear)?.hands)||row?.gear?.width||1;
  if (!Number.isInteger(width) || width<1 || start+width-1>crowGroups[zone] ||
      (zone==='hand' && row.quantity>1)) return [];
  return Array.from({length:width},(_,i)=>zone+':'+(start+i));
}
export function crowPlacement(crow,rows) {
  const stock=new Map(rows.filter(r=>r.quantity>0&&!r.containedIn).map(r=>[r.id,r]));
  const anchors=new Map(), occupied=new Map();
  for(const [place,key] of fields) {
    const row=stock.get(crow?.[key]);
    if(!row||anchors.has(row.id)) continue;
    const footprint=crowFootprint(place,row);
    if(!footprint.length||footprint.some(cell=>occupied.has(cell))) continue;
    anchors.set(row.id,place);
    for(const cell of footprint)occupied.set(cell,{row,place});
  }
  return {anchors,occupied};
}
export function crowAvailablePlaces(crow, rows, row) {
  const {occupied}=crowPlacement(crow,rows);
  return crowPlaces.filter(place=>{
    const fp=crowFootprint(place,row);
    return fp.length && fp.every(cell=>!occupied.has(cell)||occupied.get(cell).row.id===row.id);
  });
}
export function clearCrowPlace(crow,id) {
  const out={...crow};
  for(const [,key] of fields) if(out[key]===id)delete out[key];
  return out;
}
export function setCrowPlace(crow,id,place) {
  const field=crowPlaceField(place);
  return field ? {...clearCrowPlace(crow,id),[field]:id} : null;
}
// Two complete items exchange anchors, or nothing changes. Wound marks belong
// to their physical cells; they are not part of this inventory transition.
export function crowSwapPlacement(crow,rows,sourceId,targetId,destination) {
  if(sourceId===targetId)return null;
  const {anchors,occupied}=crowPlacement(crow,rows);
  const from=anchors.get(sourceId),to=anchors.get(targetId);
  if(!from||to!==destination)return null;
  const source=occupied.get(from).row,target=occupied.get(to).row;
  const cleared=clearCrowPlace(clearCrowPlace(crow,sourceId),targetId);
  if(!crowAvailablePlaces(cleared,rows,source).includes(to))return null;
  const first=setCrowPlace(cleared,sourceId,to);
  if(!crowAvailablePlaces(first,rows,target).includes(from))return null;
  return setCrowPlace(first,targetId,from);
}
export function fitCrowStock(crow,rows) {
  const {anchors,occupied}=crowPlacement(crow,rows);
  const todo=rows.filter(row=>row.quantity>0&&!row.containedIn&&!anchors.has(row.id)&&(crow?.wornItems?.[row.id]??0)<row.quantity).sort((a,b)=>
    (b.gear?.width??1)-(a.gear?.width??1));
  if(todo.reduce((n,row)=>n+(row.gear?.width??1),0)+occupied.size>crowPlaces.length)return null;
  let visited=0;
  const solve=(placed,index)=>{
    if(index>=todo.length)return placed;
    if(++visited>60000)return null;
    const row=todo[index];
    for(const where of crowAvailablePlaces(placed,rows,row)) {
      const result=solve(setCrowPlace(placed,row.id,where),index+1);
      if(result)return result;
    }
    return null;
  };
  return solve(crow,0);
}

// October PT3 Inventory Cards. Profession names in the starter catalog are
// explicit keys; localization changes the label, not these packing properties.
const twoSlots = new Set([
  'maul','greatsword','greataxe','pike','light armor','ladder','11-foot pole','tent'
]);
const stackLimits = new Map([
  ['knife',2],['нож',2],['handaxe',2],['acid vial',5],['animal feed',6],
  ['ball bearings',2],['card deck',5],['chalk',5],['compass',3],['gluepot',2],
  ['healing potion',5],['holy symbol',3],['lantern',2],['magnifying glass',2],
  ['mirror',2],['oil flask',2],['padlock',3],['poison vial',5],['quill and inkpot',5],
  ['quill and ink pot',5],['rage potion',5],['ration',6],['рацион',6],['паёк',6],['паек',6],['сытный рацион',6],['сытный паёк',6],['сытный паек',6],['hearty ration',6],
  ['smoke bomb',2],['soap',3],['spyglass',2],['torch',2],['whistle',5]
]);
export function starterGear(name) {
  const key=name.toLowerCase();
  return {width:twoSlots.has(key)?2:1,stack:stackLimits.get(key)??1,
    ...(['coin purse','кошель'].includes(key)&&{coinPurse:true})};
}


// Labels and custody counts are shared by the folio and Party. A stack is
// one item row, a pet or vehicle one asset, and nested purse coins no row.
export function crowStoreLabel(store,ru) {
  const name=store.id==='shared'?(ru?'Общий схрон':'Shared stash'):
    store.legacyShared?(ru?'Прежний общий схрон':'Former shared stash'):
    store.thrownWeapons?(ru?'Брошенное оружие':'Thrown weapons'):
    store.home&&!ru?'Home '+store.name.replace(/^Дом /,''):store.name;
  // Only trusted master projections carry remote status. Keep guest labels
  // unchanged and don't infer location or access from a label.
  if(typeof store.remote!=='boolean')return name;
  if(!store.location)return name+' · '+(ru?'Гекс не задан':'No hex set');
  return name+' · '+store.location.q+', '+store.location.r+' · '+(store.remote?(ru?'Вне гекса отряда':'Away from party'):(ru?'Здесь':'Here'));
}
export function crowStoreContents(assets,storeId) {
  return assets.filter(asset=>asset.holder===storeId);
}

// Catalogue keys are written only by generation, never inferred when
// rendering a manually named row or when migrating a legacy save.
const catalogue=new Map(Object.entries({
 'Coin purse':'Кошель','Knife':'Нож','Rope':'Верёвка','Ration':'Рацион','Holy symbol':'Священный символ',
 'Torch':'Факел','Surgical kit':'Хирургический набор','Blacksmith’s tools':'Инструменты кузнеца',
 'Axe':'Топор','Acid vial':'Флакон кислоты','Alchemist’s tools':'Инструменты алхимика',
 'Bucket':'Ведро','Healing potion':'Зелье исцеления','Lantern':'Фонарь','Oil flask':'Фляга с маслом',
 'Smoke bomb':'Дымовая бомба','Alteration stone':'Камень преображения','Bear trap':'Медвежий капкан',
 'Quiver of arrows':'Колчан стрел','Shortbow':'Короткий лук','Spyglass':'Подзорная труба',
 'Poison vial':'Флакон яда','Gluepot':'Горшочек клея','Padlock':'Навесной замок','Pot':'Котелок',
 'String':'Бечёвка','Tent':'Палатка','Chain':'Цепь','Maul':'Молот','Ball bearings':'Металлические шарики',
 'Light armor':'Лёгкая броня','Shield':'Щит','Sword':'Меч','Compass':'Компас','Journal':'Дневник',
 'Lore book (Historical Lore)':'Книга знаний (история)','Quill and inkpot':'Перо и чернильница',
 'Quill and ink pot':'Перо и чернильница','Cook’s utensils':'Поварская утварь','Hearty ration':'Сытный рацион',
 'Mirror':'Зеркало','11-foot pole':'Шест 11 футов','Musical instrument (lute)':'Лютня',
 'Greataxe':'Большая секира','Ladder':'Лестница','Animal feed':'Корм для животных','Goat':'Коза','Dog':'Собака',
 'Pike':'Пика','Rage potion':'Зелье ярости','Card deck':'Колода карт','Whistle':'Свисток','Mace':'Булава',
 'Net':'Сеть','Greatsword':'Двуручный меч','Merchant’s scales':'Торговые весы','Chalk':'Мел',
 'Grappling hook':'Крюк-кошка','Miner’s pick':'Кирка','Shovel':'Лопата','Spear':'Копьё',
 'Lore book (Monster Lore)':'Книга знаний (чудовища)','Magnifying glass':'Лупа',
 'Lore book (Nature Lore)':'Книга знаний (природа)','Crowbar':'Лом','Lockpick set':'Набор отмычек',
 'Handaxe':'Ручной топор','Soap':'Мыло','gc':'gc',
}));
const spellNames=new Map(Object.entries({'fire hands':'огненные руки','minor healing':'малое исцеление',
 spark:'искра','minor blessing':'малое благословение','summon object':'призыв предмета','bone capture':'ловушка костей',
 'minor curse':'малое проклятие','monster sense':'чутьё чудовищ','minor ward':'малый оберег',jaunt:'скачок',
 light:'свет','take shape':'смена облика',thunder:'гром','teleport object':'телепортация предмета',
 'create water':'создание воды',stream:'поток',cacophony:'какофония','minor phantasm':'малый фантом',
 'fire lance':'огненное копьё','animal form':'облик зверя',repair:'починка'}));
for(const [en,ru] of spellNames)catalogue.set('Spellbook · '+en,'Книга заклинаний · '+ru);
const starterAliases={'Кошель':'Coin purse','Нож':'Knife','Верёвка':'Rope','Рацион':'Ration','Паёк':'Ration','Паек':'Ration','Сытный рацион':'Hearty ration','Сытный паёк':'Hearty ration','Сытный паек':'Hearty ration'};
export function starterCatalogueKey(name) {
  const rationAliases={'рацион':'Ration','паёк':'Ration','паек':'Ration','сытный рацион':'Hearty ration','сытный паёк':'Hearty ration','сытный паек':'Hearty ration'};
  const key=rationAliases[name.toLowerCase()]??starterAliases[name]??name;
  return catalogue.has(key)?key:undefined;
}
export function localCrowStock(row,ru) {
  if(row.gear?.craft){
    const base=crowPT3BaseItemById(row.gear.craft.recipe);
    if(base)return (ru?'Заготовка: ':'Unfinished: ')+base[ru?'ru':'en']+' · '+row.gear.craft.points+'/'+(crowCraftRecipe(row.gear.craft.recipe)?.goal??'?');
  }
  if(row.treasureFind)return row.treasureFind[ru?'ru':'en'];
  const definition=crowPT3BaseItemById(row.gear?.itemId);
  if(definition)return definition[ru?'ru':'en'];
  const key=row.catalogue??row.gear?.catalogue;
  return key&&catalogue.has(key)?(ru?catalogue.get(key):key):row.name;
}

// Recognize the same explicit catalogue aliases as legacy rest provisioning.
export function crowRationKind(row){
 const key=row?.gear?.itemId??row?.gear?.catalogue;
 if(['crow-pt3-item-ration','Ration','Рацион','Паёк','Паек'].includes(key))return 'normal';
 if(['crow-pt3-item-hearty-ration','Hearty ration','Hearty Ration','Сытный рацион','Сытный паёк','Сытный паек'].includes(key))return 'hearty';
}
// Only canonically sized food stocks may use the quick replenish path.
export function crowRationBase(row) {
 const gear=row?.gear,kind=crowRationKind(row);
 if(!gear||gear.width!==1||gear.stack!==6||row.containedIn||!kind)return;
 return crowPT3BaseItemById(kind==='normal'?'crow-pt3-item-ration':'crow-pt3-item-hearty-ration');
}
// Each physical ration packet retains either one half or two half-units.
export const rationPackets=row=>row.rationUnits??Array(row.quantity).fill(2);
export const rationUnits=row=>row.rationUnits?.reduce((a,b)=>a+b,0)??row.quantity*2;
export const validRationUnits=(row,classic)=>row.rationUnits===undefined||(!classic&&!!crowRationKind(row)&&!row.containedIn&&!row.coinLots&&Array.isArray(row.rationUnits)&&row.rationUnits.length===row.quantity&&row.quantity>0&&row.quantity<=500&&row.rationUnits.every(n=>n===1||n===2));
export function withRationPackets(row,packets){
 const {rationUnits:_,...rest}=row;
 return {...rest,quantity:packets.length,...(packets.includes(1)&&{rationUnits:packets})};
}
export function splitRationStock(row,quantity,offset=0){
 const packets=rationPackets(row);
 return {taken:withRationPackets(row,packets.slice(offset,offset+quantity)),remaining:withRationPackets(row,[...packets.slice(0,offset),...packets.slice(offset+quantity)])};
}
export function consumeRationUnits(row,units,carriedCount=row.quantity){
 if(!row.rationUnits&&units%2===0)return units/2<=carriedCount?{...row,quantity:row.quantity-units/2}:null;
 if(row.quantity>500)return null;
 const packets=[...rationPackets(row)];
 for(const i of [...Array(carriedCount).keys()].sort((a,b)=>packets[a]-packets[b])){
  const n=Math.min(units,packets[i]);packets[i]-=n;units-=n;if(!units)break;
 }
 return units?null:withRationPackets(row,packets.filter(Boolean));
}
export const fullRationPrefix=row=>{const i=row.rationUnits?.indexOf(1)??-1;return i<0?row.quantity:i;};
export const displayedRationAmount=row=>row.rationUnits?rationUnits(row)/2:row.quantity;

export const formatRationAmount=n=>Number.isSafeInteger(n*2)&&n>=0&&n%1===0.5?(Math.floor(n)||'')+'½':String(n);
