import {treasureTables} from './crow-treasure-tables.mjs';
import {crowPT3BaseItems,crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
const prefix='crow-pt3-item-';
const item=key=>crowPT3BaseItemById(prefix+key);
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const fixed=(key,extra={})=>{const base=item(key);if(!base?.slots||!base.stack)throw Error('Missing treasure item: '+key);return {ru:base.ru,en:base.en,slots:base.slots,stack:base.stack,itemId:base.id,...(Number.isFinite(base.price)&&{value:base.price}),...extra};};
const manual=(ru,en,extra={})=>({ru,en,...extra});
const materials={steel:['Сталь','Steel'], 'blood-hide':['Кровавая шкура','Blood hide'],'undead-bone':['Кость нежити','Undead bone'],'demon-hide':['Шкура демона','Demon hide'],'angel-hide':['Шкура ангела','Angel hide'],'archmage-obsidian':['Обсидиан архимага','Archmage obsidian'],'necromancer-silver':['Серебро некроманта','Necromancer silver'],'star-diamond':['Звёздный алмаз','Star diamond'],'elemental-essence':['Сущность элементаля','Elemental essence'],yew:['Тис','Yew'],'archmage-willow':['Ива архимага','Archmage willow'],'necromancer-deathtree':['Мёртвое дерево некроманта','Necromancer deathtree'],starwood:['Звёздное дерево','Starwood']};
const metal=['steel','archmage-obsidian','necromancer-silver','star-diamond','elemental-essence'],wood=['yew','archmage-willow','necromancer-deathtree','starwood','elemental-essence'],hide=['blood-hide','undead-bone','demon-hide','angel-hide','elemental-essence'];
const upgrades={'light-armor':[500,2500,5000,10000,15000],'medium-armor':[600,3000,6000,12000,18000],'heavy-armor':[800,4000,8000,16000,24000],shield:[400,2000,4000,8000,12000]};
const heavy=new Set(['maul','greataxe','greatsword','warpick']),bows=new Set(['shortbow','longbow','crossbow']);
const qualityPrice={'alchemist-s-tools':[500,1000],'blacksmith-s-tools':[500,1000],'enchanter-s-tools':[500,1000],'block-tackle':[500,1000],'coin-purse':[500,1000],crowbar:[1000,2000],lantern:[1000,2000],ladder:[500,1000],'lockpick-set':[750,1500],'lore-book':[1000,2000],padlock:[500,1000],spyglass:[500,1000]};
const upgraded=(key,material)=>{const base=fixed(key);if(!material)return base;const index=(key==='light-armor'?hide:bows.has(key)?wood:metal).indexOf(material);const extra=(upgrades[key]??(bows.has(key)?[400,2000,4000,8000,12000]:heavy.has(key)?[600,3000,6000,12000,18000]:[500,2500,5000,10000,15000]))[index];const {itemId,...rest}=base;return {...rest,ru:base.ru+' · '+materials[material][0],en:materials[material][1]+' '+base.en,value:base.value+extra,variantBase:itemId,manualRules:true};};
const quality=(key,q)=>{const base=fixed(key),{itemId,...rest}=base;return {...rest,ru:(q==='fine'?'Превосходное качество: ':'Шедевр: ')+base.ru,en:(q==='fine'?'Fine ':'Masterwork ')+base.en,variantBase:itemId,manualRules:true,value:qualityPrice[key]?.[q==='fine'?0:1]};};
const directAlias={'empty coin purse':'coin-purse','string, 1,000 ft':'string','rope, 50 ft':'rope','pole, 11 ft':'11-foot-pole','chain, 10 ft':'chain','block and tackle':'block-tackle','glue pot':'gluepot','quill & inkpot':'quill-and-inkpot','strong poison vial':'strong-poison'};
const gem=['Агат|Agate','Александрит|Alexandrite','Аметист|Amethyst','Аквамарин|Aquamarine','Берилл|Beryl','Цитрин|Citrine','Алмаз|Diamond','Изумруд|Emerald','Гранат|Garnet','Лазурит|Lapis lazuli','Малахит|Malachite','Лунный камень|Moonstone','Морганит|Morganite','Оникс|Onyx','Опал|Opal','Жемчуг|Pearl','Перидот|Peridot','Рубеллит|Rubellite','Рубин|Ruby','Сапфир|Sapphire','Танзанит|Tanzanite','Топаз|Topaz','Турмалин|Tourmaline','Бирюза|Turquoise','Циркон|Zircon'].map(s=>s.split('|'));
const art=['Церемониальное оружие|Ceremonial weapon|','Сундук|Chest|small','Одежда|Clothing|small','Посуда|Dishware|tiny','Украшение|Jewelry|tiny','Картина|Painting|small','Скульптура|Sculpture|small','Статуэтка|Statuette|tiny','Гобелен|Tapestry|medium','Ваза|Vase|small'].map(s=>s.split('|'));
const lore=['Алхимия|Alchemy','Кузнечное дело|Blacksmithing','Зачарование|Enchanting','История|Historical Lore','Магия|Magic Lore','Чудовища|Monster Lore','Природа|Nature Lore','Религия|Religious Lore'].map(s=>s.split('|'));
const schools=['Alteration','Benefaction','Conjuration','Elemental','Illusion','Necromancy'];
const schoolRu=['Преображение','Благодеяние','Призыв','Стихии','Иллюзия','Некромантия'];
const melee=['axe','flail','glaive','greataxe','greatsword','halberd','hammer','handaxe','knife','mace','maul','pike','spear','stiletto','sword','warpick'];
const bound=(n,limits)=>limits.findIndex(x=>n<=x);
const meleeLimits=[6,12,18,24,30,36,43,50,57,63,69,75,81,88,94,100];
const dice=(trace,random,n,s,label,modifier=0)=>{const faces=Array.from({length:n},()=>1+Math.min(s-1,Math.floor(random()*s)));trace.push({label,formula:`${n}d${s}${modifier>0?'+'+modifier:modifier<0?modifier:''}`,faces});return faces.reduce((a,b)=>a+b,modifier);};
const rowName=(kind,n)=>treasureTables[kind][Math.min(101,Math.max(1,n))-1];
const byMaterial=(s,list)=>list.find(m=>s.startsWith(materials[m][1].toLowerCase()+' '));
function specific(kind,n,trace,random){
 const [ru,en]=rowName(kind,n),s=en.toLowerCase(),d=(s,label)=>dice(trace,random,1,s,label);
 if(kind==='minor'&&n<=7)return manual(ru,en,{adjudicate:true});
 if(kind==='major'&&[25,72,90].includes(n))return manual(ru,en,{adjudicate:true});
 if(s.startsWith('gem ·')){const value=Number(s.match(/[\d,]+/)[0].replaceAll(',','')), [r,e]=gem[Math.floor((d(100,'gem')-1)/4)];return fixed('gem',{ru:r+' · '+value+' зм',en:e+' · '+value+' gc',value});}
 if(s.startsWith('art object ·')){const value=Number(s.match(/[\d,]+/)[0].replaceAll(',','')),[r,e,size]=art[d(10,'art')-1];return size?fixed('art-object-'+size,{ru:r+' · '+value+' зм',en:e+' · '+value+' gc',value}):manual(r+' · '+value+' зм',e+' · '+value+' gc',{value,adjudicate:true});}
 if(s.includes('spellbook')){const rank=Number(s.match(/rank (\d)/)[1]), schoolIndex=d(6,'spellbook school')-1,school=schools[schoolIndex];const choices=crowPT3BaseItems.filter(i=>i.kind==='spellbook'&&i.rank===rank&&i.school===school&&i.stack&&i.slots).map(i=>i.id);return manual(ru+' · '+schoolRu[schoolIndex],en+' · '+school,{...(choices.length?{choices}:{adjudicate:true})});}
 if(s.includes('lore book')){const [r,e]=lore[bound(d(100,'lore specialty'),[12,24,36,49,62,74,87,100])],q=s.startsWith('fine')?'fine':s.startsWith('masterwork')?'masterwork':undefined;const b=q?quality('lore-book',q):fixed('lore-book');return {...b,ru:b.ru+' · '+r,en:b.en+' · '+e};}
 if(kind==='minor'&&[46,67].includes(n))return manual(ru,en,{adjudicate:true});
 if(kind==='minor'&&[20,21].includes(n)){const rounds=dice(trace,random,2,10,'ammunition count',-1);const b=fixed(n===20?'case-of-20-crossbow-bolts':'quiver-of-arrows',{ammoRemaining:rounds});return {...b,ru:ru.replace(/2d10.?1|2к10.?1/gi,String(rounds)),en:en.replace(/2d10.?1/gi,String(rounds))};}
 if(s.includes('ammunition:')){const material=byMaterial(s,metal),key=d(6,'ammunition type')<=4?'quiver-of-arrows':'case-of-20-crossbow-bolts',total=10*dice(trace,random,3,6,'ammunition count'),base=fixed(key),extra=[500,2500,5000,10000,15000][metal.indexOf(material)];const lots=[];for(let left=total;left>0;left-=20){const count=Math.min(20,left);lots.push({...upgraded(key,material),ru:base.ru+' · '+materials[material][0]+' '+count,en:materials[material][1]+' '+base.en+' '+count,value:Math.floor((25+extra)*count/100),rounds:count});}return lots;}
 if(s==='enchanted weapon or armor'){
  const type=d(6,'enchanted item'),key=type<=2?['shield','light-armor','light-armor','medium-armor','medium-armor','heavy-armor'][d(6,'armor')-1]:type<=5?melee[bound(d(100,'melee weapon'),meleeLimits)]:['crossbow','crossbow','longbow','longbow','shortbow','shortbow'][d(6,'ranged weapon')-1];const list=key==='light-armor'?hide:bows.has(key)?wood:metal,idx=bound(d(100,'base material'),[25,50,70,85,95,100]);const base=upgraded(key,idx?list[idx-1]:undefined);return {...base,ru:base.ru+' · зачарование',en:base.en+' · enchanted',adjudicate:true,enchantment:true}; // October Ref references but omits maximum complexity table; do not guess.
 }
 if(s.includes('melee weapon')||s.includes('ranged weapon')){const ranged=s.includes('ranged'),key=ranged?['crossbow','crossbow','longbow','longbow','shortbow','shortbow'][d(6,'ranged weapon')-1]:melee[bound(d(100,'melee weapon'),meleeLimits)],material=byMaterial(s,ranged?wood:metal);return upgraded(key,material);}
 if(/(shield|armor)$/.test(s)){const key=slug(s.match(/(?:light|medium|heavy) armor|shield$/)[0]),mat=byMaterial(s,key==='light-armor'?hide:metal);return upgraded(key,mat);}
 if(s.endsWith(' log')||s.endsWith(' bar')){const typed={'iron bar':'crafting-material-bar-iron','treated iron bar':'crafting-material-bar-treated-iron','hickory log':'crafting-material-log-hickory'};const b=fixed(typed[s]??(s.endsWith(' log')?'crafting-material-log':'crafting-material-bar'));const value={'hickory log':5,'iron bar':5,'yew log':80,'treated iron bar':100,'archmage willow log':400,'archmage obsidian bar':500,'necromancer deathtree log':800,'necromancer silver bar':1000,'starwood log':1600,'star diamond bar':2000}[s];return {...b,ru,en,value};}
 const q=s.includes('masterwork')?'masterwork':s.includes('fine')?'fine':undefined;
 if(q){const key=slug(s.replace('empty ','').replace(q+' ',''));return quality(key==='block-and-tackle'?'block-tackle':key,q);}
 const key=directAlias[s]??slug(s);return fixed(key);
}
export function rollCrowTreasure(kind,random=Math.random,modifier=0){
 if(!['minor','major'].includes(kind)||!Number.isInteger(modifier)||modifier< -10||modifier>16)return null;
 const trace=[],items=[];let calls=0;
 function rollTable(table,mod){if(++calls>32){items.push(manual('Цепочка таблиц: решение мастера','Table chain: GM decision',{adjudicate:true}));return;}
  const n=dice(trace,random,1,100,table,mod),row=n;
  if(row<1){items.push(manual('Результат ниже 1: решение мастера','Result below 1: GM decision',{adjudicate:true,table,roll:1}));return;}
  if(row>=101){rollTable(table,0);rollTable(table,0);return;}
  if(table==='minor'&&row===100||table==='major'&&row===1){rollTable(table==='minor'?'major':'minor',0);return;}
  const found=specific(table,row,trace,random);for(const x of Array.isArray(found)?found:[found])items.push({...x,table,roll:row});
 }
 rollTable(kind,modifier);return {kind,modifier,trace,items};
}

// The Ref pp. 18–19 provides all enchantment bands; the named Maximum
// Enchantment Complexity table is missing from this playtest packet. A GM
// supplies its limit, then the actual secondary d100s fill that budget.
const enchantments={
 shield:[['Demon’s Head','Голова демона',1,1000,17],['Glow','Свечение',1,1000,34],['Luring','Приманка',1,1000,51],['Spell-Storing','Хранение чар',1,1000,68],['Banishing','Изгнание',3,5000,82],['Dancing','Танцующий',3,5000,96],['Flying','Полёт',4,7500,100]],
 armor:[['Feather','Перо',1,1000,7],['Glow','Свечение',1,1000,14],['Heavy','Тяжесть',1,500,21],['Luring','Приманка',1,1000,28],['Silent','Тишина',1,1000,35],['Slick','Скользкость',1,1000,42],['Spell-Storing','Хранение чар',1,1000,49],['Waterwalking','Хождение по воде',1,500,56],['Deep','Глубина',2,3000,62],['Telepathic Node','Телепатический узел',2,2000,68],['Banishing','Изгнание',3,5000,73],['Speedy','Скорость',3,5000,78],['Sustaining','Поддержание',3,5000,83],['Victory','Победа',3,5000,88],['Climbing','Лазание',4,7500,92],['Passthrough','Прохождение',4,7500,96],['Revenge','Месть',4,10000,100]],
 ranged:[['Absorbing','Поглощение',1,500,7],['Defending','Защита',1,1000,14],['Impact','Удар',1,1000,21],['Raging','Ярость',1,1000,28],['Slaying','Убийца',1,1000,35],['Vicious','Жестокость',1,500,42],['Exploding','Взрыв',2,2000,48],['Frosty','Мороз',2,4000,54],['Lightning','Молния',2,2000,60],['Poisoning','Отравление',2,2000,66],['Sworn Foe','Заклятый враг',2,2000,72],['Dancing','Танцующий',3,5000,76],['Flaming','Пламя',3,5000,80],['Hungry','Голод',3,5000,84],['Infinity','Бесконечность',3,5000,88],['Gashing','Рассечение',4,10000,92],['Teleporting','Телепортация',4,10000,96],['Weakening','Ослабление',4,7500,100]],
 melee:[['Absorbing','Поглощение',1,500,8],['Defending','Защита',1,1000,16],['Impact','Удар',1,1000,24],['Raging','Ярость',1,1000,32],['Slaying','Убийца',1,1000,40],['Vicious','Жестокость',1,500,48],['Exploding','Взрыв',2,2000,54],['Frosty','Мороз',2,4000,60],['Lightning','Молния',2,2000,66],['Poisoning','Отравление',2,2000,72],['Sworn Foe','Заклятый враг',2,2000,78],['Dancing','Танцующий',3,5000,82],['Flaming','Пламя',3,5000,86],['Hungry','Голод',3,5000,90],['Gashing','Рассечение',4,10000,92],['Hewing','Рубка',4,7500,94],['Returning','Возврат',4,7500,96],['Teleporting','Телепортация',4,10000,98],['Weakening','Ослабление',4,7500,100]]
};
export function resolveTreasureEnchant(found,complexity,random=Math.random){
 if(!found.enchantment||!Number.isInteger(complexity)||complexity<1||complexity>4)return null;
 const base=crowPT3BaseItemById(found.variantBase??found.itemId);if(!base)return null;
 const key=base.kind==='shield'?'shield':base.kind==='armor'?'armor':bows.has(base.id.slice(prefix.length))?'ranged':'melee';
 const table=enchantments[key],rolls=[],enchants=[];let left=complexity;
 for(let attempts=0;left&&attempts<32;attempts++){
  const n=dice(rolls,random,1,100,'enchantment'),e=table.find(x=>n<=x[4]);
  if(e[2]>left||enchants.some(x=>x[0]===e[0]))continue;
  enchants.push(e);left-=e[2];
 }
 if(left)return {trace:rolls,item:found,complete:false};
 const {enchantment,adjudicate,itemId,...rest}=found;return {trace:rolls,complete:true,item:{...rest,variantBase:found.variantBase??itemId,manualRules:true,magic:true,ru:(found.ru.split(' · зачарование')[0]+' · '+enchants.map(x=>x[1]).join(', ')).slice(0,150),en:(found.en.split(' · enchanted')[0]+' · '+enchants.map(x=>x[0]).join(', ')).slice(0,150),value:(found.value??0)+enchants.reduce((s,x)=>s+x[3],0)}};
}
