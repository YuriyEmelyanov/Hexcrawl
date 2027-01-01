// Merchandise at a visited Crows PT3 institution. Canonical item records are
// shared with inventory; no stock, authority, or balance mutation here.
// Source: Character booklet PT3, PDF pp. 32–44 (equipment), 46–47 (pets,
// vehicles, barding and employment), 50 (Trade), 54–60 (institutions), 62
// (other villages). Ref booklet animal/human stat blocks provide Power.
import {crowPT3BaseItems,crowPT3InventoryItems,crowPT3CreaturePartItems} from './crow-pt3-base-items.mjs';
import animals from './crow-opponents-animals.mjs';
import humans from './crow-opponents-humans.mjs';

const prefix='crow-pt3-item-';
const byKey=new Map(crowPT3InventoryItems.map(x=>[x.id.slice(prefix.length),x]));
const types={smithy:4,crypt:5,shop:3,inn:5,temple:5,alchemyLab:4,auctionHouse:5,barracks:5,beacon:5,bookshop:6,enchanter:4,stable:5,crowsGuild:5};
const stock=new Map();
const add=(type,row,minimum=1)=>{
 const records=stock.get(type)??[];
 if(records.some(x=>x.row.id===row.id))throw Error('Duplicate merchandise '+type+'/'+row.id);
 records.push({minimum,row});stock.set(type,records);
};
const request=(type,id,ru,en,price,service,minimum=1,hintRu='',hintEn='',group=undefined)=>{
 add(type,{id,ru,en,price,mode:'request',service,...(hintRu&&{hintRu}),...(hintEn&&{hintEn}),...(group&&{group})},minimum);
};
function direct(type,key,service='trade',minimum=1,priceOverride,group){
 const item=byKey.get(key);
 if(!item||!Number.isInteger(item.stack)||!Number.isInteger(item.slots)||!Number.isFinite(priceOverride??item.price))throw Error('Missing canonical priced item '+key);
 add(type,{id:item.id,itemId:item.id,ru:item.ru,en:item.en,price:priceOverride??item.price,mode:'direct',service,...(group&&{group})},minimum);
}

// Gear table, explicit price takes precedence over earlier card metadata.
const gear={
 '11-foot-pole':5,'alchemist-s-tools':15,'animal-feed':1,'ball-bearings':10,'bear-trap':300,
 'blacksmith-s-tools':15,'block-tackle':100,bucket:2,caltrops:10,candle:1,'card-deck':1,
 chain:10,chalk:1,'coin-purse':1,'cold-weather-gear':10,compass:10,'cook-s-utensils':15,
 crowbar:10,'enchanter-s-tools':15,'grappling-hook':10,'holy-symbol':15,journal:2,lantern:25,
 'oil-flask':5,ladder:30,'lockpick-set':25,'lore-book':50,'magnifying-glass':100,
 'merchant-s-scales':50,'miner-s-pick':10,mirror:100,'musical-instrument':100,padlock:25,
 pitons:10,pot:25,ration:2,rope:2,shovel:10,soap:5,spyglass:100,string:1,'surgical-kit':100,
 tent:100,torch:2,whistle:5,
 // Mundane equipment priced on the Inventory Cards rather than Gear table.
 net:5,'quill-and-inkpot':5,gluepot:150
};
for(const [key,price] of Object.entries(gear))direct('shop',key,'trade',1,price,'gear');

// Standard, fine and masterwork equipment, distinct products. Variants not
// supported by the canonical inventory schema are GM requests, never falsely
// granted as the unmodified base card.
const variants={
 'alchemist-s-tools':[500,1000],'blacksmith-s-tools':[500,1000],
 'enchanter-s-tools':[500,1000],'block-tackle':[500,1000],
 'coin-purse':[500,1000],compass:[1000,2000],crowbar:[1000,2000],
 lantern:[1000,2000],ladder:[500,1000],'lockpick-set':[750,1500],
 'lore-book':[1000,2000],padlock:[500,1000],rope:[500,1000],spyglass:[500,1000]
};
const quality=(type,key,service,minFine,minMaster)=>{
 const item=byKey.get(key);
 for(const [index,price] of variants[key].entries()){
  const quality=index===0?'fine':'masterwork';
  request(type,prefix+key+'-'+quality,(index===0?'Превосходное качество: ':'Шедевр: ')+item.ru,(index===0?'Fine ':'Masterwork ')+item.en,
    price,service,index===0?minFine:minMaster,'Особое качество: требуется подтверждение мастера.','Special quality: GM confirmation required.','variants');
 }
};
for(const key of Object.keys(variants))quality('shop',key,'trade',2,3);

const smithGear={'ball-bearings':1,'bear-trap':2,'block-tackle':1,caltrops:1,chain:1,'lockpick-set':1,'miner-s-pick':1,padlock:1,pitons:1,pot:1,shovel:1};
for(const [key,complexity] of Object.entries(smithGear))direct('smithy',key,'trade',complexity,gear[key],'gear');
for(const key of ['block-tackle','lockpick-set','padlock'])quality('smithy',key,'trade',2,3);
direct('smithy','blacksmith-s-tools','trade',1,gear['blacksmith-s-tools'],'gear');quality('smithy','blacksmith-s-tools','trade',1,1);
for(const item of crowPT3BaseItems.filter(i=>['weapon','armor','shield','ammunition'].includes(i.kind)&&Number.isFinite(i.price)))direct('smithy',item.id.slice(prefix.length),'trade',1,undefined,item.kind);

const alchemy={'acid-vial':1,'strong-acid-vial':2,'demolition-bomb':3,'fire-bomb':1,'force-bomb':4,gluepot:1,
 'hallucinogenic-poison':3,'healing-potion':1,'greater-healing-potion':3,'phasing-potion':4,'poison-vial':1,'strong-poison':2,
 'rage-potion':2,'sleep-poison':3,'smoke-bomb':1,'speed-potion':1,'truth-poison':2,'weakening-gas-bomb':2};
for(const [key,complexity] of Object.entries(alchemy))direct('alchemyLab',key,'trade',complexity,undefined,'alchemy');
for(const key of ['oil-flask','soap','torch','alchemist-s-tools'])direct('alchemyLab',key,'trade',1,gear[key],'gear');
quality('alchemyLab','alchemist-s-tools','trade',1,1);

const enchanted={'boom-wand':2,'chaos-key':1,'chicken-bag':3,'cozy-cottage':4,'crown-of-lightning':4,'death-ring':2,
 'death-s-tree-branch':3,'earthfriend-wand':3,'feather-poulaines':2,'goat-belt':1,'hurling-wand':2,'life-ring':2,
 'minor-telekinesis-ring':1,'monster-trap':4,'narration-gloves':4,'necklace-of-teeth':1,'plague-mask':1,
 'puddle-girdle':3,'spider-box':2,'whistle-of-dog-summoning':2};
for(const [key,complexity] of Object.entries(enchanted))direct('enchanter',key,'trade',complexity,undefined,'magic');
direct('enchanter','enchanter-s-tools','trade',1,gear['enchanter-s-tools'],'gear');quality('enchanter','enchanter-s-tools','trade',1,1);
// Booklet names this item Stranger's Eye; card says Monocle. Do not equate
// the two unverified identities for an automatic purchase.
request('enchanter','strangers-eye','Глаз незнакомца','Stranger’s Eye',500,'trade',1,
 'Название в книге и карточке различается; предмет уточняет мастер.','Book and card name differ; GM confirms item identity.','magic');

for(const item of crowPT3BaseItems.filter(i=>i.kind==='spellbook'&&Number.isInteger(i.rank)&&i.rank>=0&&i.rank<=5&&Number.isFinite(i.price)))
 direct('bookshop',item.id.slice(prefix.length),'spellbooks',item.rank+1,undefined,'spellbooks');
direct('bookshop','lore-book','lore',1,50,'books');quality('bookshop','lore-book','lore',3,5);

// Upgraded suit/shield, weapon and ammunition purchase. Complexity limits
// apply to variants, not to the existing base card. Prices in the tables are
// surcharges; list full price when a base item is uniquely specified.
const lightMaterials=[['blood-hide','Кровавая шкура','Blood hide',1,500],['undead-bone','Кость нежити','Undead bone',2,2500],
 ['demon-hide','Шкура демона','Demon hide',3,5000],['angel-hide','Шкура ангела','Angel hide',4,10000],['elemental-essence','Сущность элементаля','Elemental essence',4,15000]];
const commonMaterials=[['steel','Сталь','Steel',1],['archmage-obsidian','Обсидиан архимага','Archmage obsidian',2],
 ['necromancer-silver','Серебро некроманта','Necromancer silver',3],['star-diamond','Звёздный алмаз','Star diamond',4],['elemental-essence','Сущность элементаля','Elemental essence',4]];
const upgradedArmor={'light-armor':[500,2500,5000,10000,15000],'medium-armor':[600,3000,6000,12000,18000],
 'heavy-armor':[800,4000,8000,16000,24000],shield:[400,2000,4000,8000,12000]};
for(const [key,surcharges] of Object.entries(upgradedArmor)){
 const item=byKey.get(key),materials=key==='light-armor'?lightMaterials:commonMaterials;
 materials.forEach(([id,ru,en,complexity],index)=>{
  request('smithy',prefix+key+'-'+id,item.ru+' · '+ru,item.en+' · '+en,item.price+surcharges[index],
   'trade',complexity,'Вариант доспеха или щита; проверяет мастер.','Armor or shield variant; GM confirmation required.','upgradedArmor');
 });
}
// Barding is sold by the blacksmith. Its base armor cost scales with
// the pet's size; it is a separate fit/placement issue for the GM.
for(const key of ['light-armor','medium-armor','heavy-armor']){
 const item=byKey.get(key);
 for(const [size,ru,en,multiplier] of [['medium','среднего','Medium',2],['large','крупного','Large',4],['huge','огромного','Huge',8]]){
  request('smithy',prefix+key+'-barding-'+size,item.ru+' для '+ru+' животного',en+' pet barding · '+item.en,item.price*multiplier,'trade',1,
    'Доспех животного; размер и слоты проверяет мастер.','Pet armor; GM confirms creature size and slots.','barding');
 }
}
const wood=[['yew','Тис','Yew',1,400],['archmage-willow','Ива архимага','Archmage willow',2,2000],['necromancer-deathtree','Мёртвое дерево некроманта','Necromancer deathtree',3,4000],['starwood','Звёздное дерево','Starwood',4,8000],['elemental-essence','Сущность элементаля','Elemental essence',4,12000]];
const heavyWeapons=new Set(['maul','greataxe','greatsword','warpick']),bows=new Set(['shortbow','longbow','crossbow']);
for(const item of crowPT3BaseItems.filter(i=>i.kind==='weapon'&&Number.isFinite(i.price))){
 const key=item.id.slice(prefix.length);
 const materials=bows.has(key)?wood:commonMaterials.map((m,i)=>[...m,(heavyWeapons.has(key)?[600,3000,6000,12000,18000]:[500,2500,5000,10000,15000])[i]]);
 for(const [id,ru,en,complexity,extra] of materials)request('smithy',item.id+'-'+id,item.ru+' · '+ru,item.en+' · '+en,item.price+extra,
  'trade',complexity,'Улучшенный предмет; проверяет мастер.','Upgraded item; GM confirmation required.','upgradedWeapons');
}
for(const key of ['quiver-of-arrows','case-of-20-crossbow-bolts']){
 const item=byKey.get(key);
 for(const [index,[id,ru,en,complexity]] of commonMaterials.entries()){
  request('smithy',item.id+'-'+id+'-100',(key==='quiver-of-arrows'?'100 стрел':'100 болтов')+' · '+ru,(key==='quiver-of-arrows'?'100 arrows':'100 bolts')+' · '+en,
    5*item.price+[500,2500,5000,10000,15000][index],'trade',complexity,'Цена за 100 единиц; улучшенные боеприпасы.','Price for 100 rounds; upgraded ammunition.','upgradedWeapons');
 }
}

// Named enchantments with a price addition, not an item to add separately.
// The target base item and combined complexity need GM confirmation.
const armorEnchantments=[
 ['banishing','Изгнание','Banishing',3,5000,'both'],['climbing','Лазание','Climbing',4,7500,'suit'],['dancing','Танцующий','Dancing',3,5000,'shield'],
 ['deep','Глубина','Deep',2,3000,'suit'],['demons-head','Голова демона','Demon’s Head',1,1000,'shield'],['feather','Перо','Feather',1,1000,'suit'],
 ['flying','Полёт','Flying',4,7500,'shield'],['glow','Свечение','Glow',1,1000,'both'],['heavy','Тяжесть','Heavy',1,500,'suit'],
 ['luring','Приманка','Luring',1,1000,'both'],['passthrough','Прохождение','Passthrough',4,7500,'suit'],['revenge','Месть','Revenge',4,10000,'suit'],
 ['silent','Тишина','Silent',1,1000,'suit'],['slick','Скользкий','Slick',1,1000,'suit'],['speedy','Скорость','Speedy',3,5000,'suit'],
 ['spell-storing','Хранение чар','Spell-Storing',1,1000,'both'],['sustaining','Поддержание','Sustaining',3,5000,'suit'],
 ['telepathic-node','Телепатический узел','Telepathic Node',2,2000,'suit'],['victory','Победа','Victory',3,5000,'suit'],['waterwalking','Хождение по воде','Waterwalking',1,500,'suit']
];
const weaponEnchantments=[
 ['absorbing','Поглощение','Absorbing',1,500],['dancing','Танцующий','Dancing',3,5000],['defending','Защита','Defending',1,1000],
 ['exploding','Взрыв','Exploding',2,2000],['flaming','Пламя','Flaming',3,5000],['frosty','Мороз','Frosty',2,4000],
 ['gashing','Рассечение','Gashing',4,10000],['hewing','Рубка','Hewing',4,7500],['hungry','Голод','Hungry',3,5000],
 ['impact','Удар','Impact',1,1000],['infinity','Бесконечность','Infinity',3,5000],['lightning','Молния','Lightning',2,2000],
 ['poisoning','Отравление','Poisoning',2,2000],['raging','Ярость','Raging',1,1000],['returning','Возврат','Returning',4,7500],
 ['slaying','Убийца','Slaying',1,1000],['sworn-foe','Заклятый враг','Sworn Foe',2,2000],['teleporting','Телепортация','Teleporting',4,10000],
 ['vicious','Жестокость','Vicious',1,500],['weakening','Ослабление','Weakening',4,7500]
];
for(const [id,ru,en,complexity,price,target] of armorEnchantments){
 const ruTarget={both:'доспех или щит',suit:'доспех',shield:'щит'}[target],enTarget={both:'suit or shield',suit:'suit',shield:'shield'}[target];
 request('enchanter','armor-enchant-'+id,ru+' · '+ruTarget,en+' · '+enTarget,price,'trade',complexity,
  'Доплата к цене предмета; сложность '+complexity+'.','Surcharge to item price; complexity '+complexity+'.','enchantments');
}
for(const [id,ru,en,complexity,price] of weaponEnchantments)
 request('enchanter','weapon-enchant-'+id,ru+' · оружие',en+' · weapon',price,'trade',complexity,
  'Доплата к цене оружия; сложность '+complexity+'.','Surcharge to weapon price; complexity '+complexity+'.','enchantments');

// The beacon's medallion needs provenance from the precise beacon, which the
// generic inventory card does not store. Keep this a manual request.
request('beacon',prefix+'beacon-medallion','Медальон маяка','Beacon Medallion',500,'medallion',1,
 'Привязка к этому маяку; подтверждает мастер.','Bound to this beacon; GM confirmation.','magic');

direct('stable','animal-feed','feed',1,1,'gear');
const petPrice=[10,25,100,250,1000,2500,5000,7500,10000,15000,20000];
for(const pet of animals.filter(p=>Number.isInteger(p.power)&&p.power>=0&&p.power<=10))
 request('stable','pet-'+pet.id,pet.name.ru,pet.name.en,petPrice[pet.power],'pet',Math.max(1,Math.ceil(pet.power/2)),
  'Мощь '+pet.power+'; наличие животного определяет мастер.','Power '+pet.power+'; animal availability is set by the GM.','pets');
const vehicles=[['cart','Повозка','Cart',1000],['wagon','Фургон','Wagon',5000],['freight-wagon','Грузовая повозка','Freight Wagon',15000],
 ['canoe','Каноэ','Canoe',250],['rowboat','Вёсельная лодка','Rowboat',500],['keelboat','Килевая лодка','Keelboat',15000]];
for(const [id,ru,en,price] of vehicles)request('stable','vehicle-'+id,ru,en,price,'vehicle',1,
 'Транспорт; создаётся отдельной сущностью, подтверждает мастер.','Vehicle is a separate entity; GM confirmation.','vehicles');
for(const p of humans.filter(p=>Number.isInteger(p.power)&&p.power>=0&&p.power<=10))
 request('barracks','hireling-'+p.id,p.name.ru,p.name.en,Math.max(10,p.power*10),'hire',Math.max(1,Math.ceil(p.power/2)),
  'Мощь '+p.power+'; оплата в день, плюс рацион.','Power '+p.power+'; daily pay plus ration.','hirelings');

// Auction stock is never certain: expose a named query for each known item
// or true variant (not an add-on service, pet, hireling or vehicle). Inn's
// travelling merchant likewise needs a once-per-cycle GM decision.
const transferable=new Map();
for(const type of ['shop','smithy','alchemyLab','bookshop','enchanter']){
 for(const {row} of stock.get(type)??[]){
  if(row.group==='enchantments')continue;
  if(!transferable.has(row.id))transferable.set(row.id,row);
 }
}
for(const [id,row] of transferable){
 request('auctionHouse',id,row.ru,row.en,row.price,'buy',1,'Шанс наличия и итоговая цена определяются на аукционе.','Auction determines availability and final price.',row.group);
 // Present the merchant's exact 25% markup as a hint and leave calculation
 // to the host (base price must not be mistaken for an unconditional total).
 request('inn',id,row.ru,row.en,row.price,'travellingMerchant',5,'Раз в цикл; цена товара +25%, мастер подтверждает.','Once per cycle; item price +25%, GM confirmation.',row.group);
}

// p.45/p.54: only the auction can offer raw creature parts for purchase;
// it must check availability and variable price, and never offers elemental.
for(const item of crowPT3CreaturePartItems){
 if(item.partType==='elemental')continue;
 request('auctionHouse',item.id,item.ru,item.en,item.price,'buy',1,
  'Наличие и итоговую цену определяет аукцион.','Auction determines availability and final price.','materials');
}
export function crowsInstitutionMerchandise(site){
 if(!site||!Array.isArray(site.buildings)||!Number.isInteger(site.prosperity)||site.prosperity< -10||site.prosperity>10)return [];
 const out=[],seen=new Set();
 for(const {type,level} of site.buildings){
  if(seen.has(type)||!Object.hasOwn(types,type)||!Number.isInteger(level)||level<1||level>types[type])continue;
  seen.add(type);
  if(type==='inn'&&site.prosperity!==10)continue;
  for(const {row,minimum} of stock.get(type)??[]){
   if(minimum>level)continue;
   out.push({type,level,...row});
  }
 }
 return out;
}

// Which canonical physical inventory entries this merchant BUYS from heroes.
// Level gates what the shop sells, not what it accepts. Base price is the
// book-table price; actual sale value is authoritative per buyer/site and
// current prosperity band. Unpriced materials/treasure and auction sales
// never receive invented prices or automatic credit.
export function crowsInstitutionSaleOffers(site){
 if(!site||!Array.isArray(site.buildings)||!Number.isInteger(site.prosperity)||site.prosperity< -10||site.prosperity>10)return [];
 const out=[],seen=new Set();
 const pick=(type,level,key,price,mode='direct',service='trade')=>{
  const item=byKey.get(key);
  if(!item||!item.stack||!item.slots)return;
  const dedup=type+'/'+item.id;
  if(seen.has(dedup))return;
  seen.add(dedup);
  out.push({type,level,itemId:item.id,id:item.id,ru:item.ru,en:item.en,...(Number.isFinite(price)&&{price}),mode,service});
 };
 for(const {type,level} of site.buildings){
  if(!Object.hasOwn(types,type)||!Number.isInteger(level)||level<1||level>types[type])continue;
  if(['shop','smithy','alchemyLab','enchanter','bookshop','stable'].includes(type)){
   // Reuse every verified canonical, priced ordinary lot without applying
   // the level threshold for its sale to the merchant.
   for(const {row} of stock.get(type)??[]){
    if(row.mode==='direct')pick(type,level,row.itemId.slice(prefix.length),row.price,'direct',row.service);
   }
  }
  switch(type){
   case 'shop':
    for(const key of ['art-object-tiny','art-object-small','art-object-medium','gem'])pick(type,level,key,undefined,'request');
    break;
   case 'smithy':
    for(const key of ['crafting-material-bar','crafting-material-log','crafting-material-bar-iron','crafting-material-bar-treated-iron','crafting-material-log-hickory'])pick(type,level,key,undefined,'request');
    break;
   case 'alchemyLab':
    // p.54: monster parts used as ingredients; animals are explicitly not
    // monsters (The Ref). The elemental material is not a verified alchemy
    // ingredient. An unspecified legacy card needs the GM to identify it.
    pick(type,level,'creature-part',undefined,'request');
    for(const item of crowPT3CreaturePartItems.filter(i=>!['animal','elemental'].includes(i.partType)))
     pick(type,level,item.id.slice(prefix.length),item.price);
    // Inventory Card exists, but explicit crafting complexity is not
    // established by the Character booklet's trade table. Safe resale
    // appraisal request; do not infer a merchant selling-level.
    pick(type,level,'blood-concoction',byKey.get('blood-concoction')?.price,'request');
    break;
   case 'enchanter':
    for(const key of ['gem','creature-part'])pick(type,level,key,undefined,'request');
    // p.44 Slaying uses parts of a chosen creature type; The Rules defines
    // creatures to include animals, and other ordinary types appear in recipes. For the elemental
    // part (only verified in upgrades) the specific buyer remains a GM choice.
    for(const item of crowPT3CreaturePartItems.filter(i=>i.partType!=='elemental'))
     pick(type,level,item.id.slice(prefix.length),item.price);
    pick(type,level,'creature-part-elemental',3000,'request');
    pick(type,level,'stranger-s-monocle',byKey.get('stranger-s-monocle')?.price,'request');
    break;
   case 'auctionHouse':
    // The auction house can sell anything. Its d10 × prosperity price is
    // variable and some physical cards have no fixed rulebook value.
    for(const item of crowPT3InventoryItems){
     if(item.kind==='placeholder')continue;
     // Exclude the abstract item-model placeholders, retain known treasure,
     // materials, unique and magic cards as appraisal requests.
     const key=item.id.slice(prefix.length);
     pick(type,level,key,gear[key]??item.price,'request','sell');
    }
    break;
  }
 }
 return out;
}
