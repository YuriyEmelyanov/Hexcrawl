// Mechanical encounter outputs based on public PT3 Ref pp. 1–12, 41–67.
// Original concise labels, not the book's descriptive text. GM chooses the
// situation/nearby dungeon/environment and may discard any rolled suggestion.
import {crowPT3Opponents} from './crow-opponents-catalog.mjs';
import {automaticCrowsEnvironment} from '../../src/crowsEnvironment.ts';
const d=(n,s,r)=>{const faces=Array.from({length:n},()=>1+Math.min(s-1,Math.floor(r()*s))),total=faces.reduce((a,b)=>a+b,0);if(r.record)for(let i=0;i<faces.length;i+=20){const chunk=faces.slice(i,i+20);r.record({formula:chunk.length+'d'+s,faces:chunk,total:chunk.reduce((a,b)=>a+b,0)});}return total;};
const b=(ru,en)=>({ru,en}),actor=(id,n)=>({id,n});
const profile=new Map(crowPT3Opponents.map(x=>[x.id,x]));
const group=(entries,lang)=>entries.map(({id,n})=>n+' × '+(profile.get(id)?.name?.[lang]??id)).join(', ');
const choice=(entries,n)=>entries.find(([end])=>n<=end)?.[1];
const families=['angel','blood-creature','demon','plant','undead'];
const monsterWeights=[[9,'1dA'],[18,'2dA'],[27,'1dB'],[36,'1C'],[42,'1C+1dA'],[48,'1C+1dB'],[54,'2C'],[60,'1D'],[65,'1D+1dA'],[69,'1D+1dB'],[73,'2D'],[77,'1E'],[80,'1E+1dA'],[83,'1E+1dB'],[86,'2E'],[89,'1F'],[91,'1F+1dA'],[93,'1F+1dB'],[95,'2F'],[96,'1G'],[97,'1G+1dA'],[98,'1G+1dB'],[99,'1H'],[100,'1H+1dA']];
const monsterBehaviors=[[5,b('Погоня','Pursuit')],[8,b('Прячутся от угрозы','Cowering')],[18,b('Пируют','Feeding')],[28,b('Охраняют','Guarding')],[38,b('Атакуют ненавистное','Hostile toward something')],[58,b('Охотятся','Hunting')],[68,b('Затаились','Stalking')],[78,b('В ловушке','Trapped')],[98,b('Перемещаются','Traveling')],[100,b('Без сознания','Unconscious')]];
// Format: fixed count or nd6 followed by catalog species ID. Table boundaries are factual game mechanics.
const animals={
 coast:[[1,'1:crocodile'],[2,'2:crocodile'],[3,'1d:crow-giant'],[4,'1:hawk'],[5,'1:monitor-lizard'],[6,'2:monitor-lizard'],[7,'1:snake-constrictor'],[8,'1:snake-venomous'],[9,'1:snake-venomous-giant'],[10,'1:spider-giant']],
 cold:[[1,'1:bear'],[2,'2:bear'],[3,'1:bear-cave'],[4,'2:bear-cave'],[5,'2d:deer'],[6,'1d:ox'],[7,'2d:ox'],[8,'1d:wolf'],[9,'1:wolf-dire'],[10,'1:wolf-dire+1d:wolf']],
 desert:[[7,'1:cat-big'],[13,'1d:cat-big'],[20,'2d:dog'],[27,'1:elephant'],[33,'2d:elephant'],[40,'1:monitor-lizard'],[46,'2:monitor-lizard'],[53,'1:scorpion-giant'],[59,'2:scorpion-giant'],[66,'1:snake-constrictor'],[73,'1:snake-venomous'],[80,'1:snake-venomous-giant'],[87,'2d:snake-venomous'],[94,'1:spider-giant'],[100,'2:spider-giant']],
 forest:['1:ape','1d:ape','1:bear','2:bear','1:cat-big','1:wildcat','1d:crow-giant','2d:deer','2d:dog','1:elephant','2d:elephant','1:hawk','1:snake-constrictor','1:snake-venomous','1:snake-venomous-giant','1:snake-venomous-giant+1d:snake-venomous','1:spider-giant','2:spider-giant','1d:wolf','1:wolf-dire+1d:wolf'].map((v,i)=>[5*(i+1),v]),
 plains:['1:bear','2:bear','1:cat-big','1d:cat-big','1:wildcat','1d:deer','2d:deer','1:dog','2d:dog','1:elephant','2d:elephant','1:hawk','2:hawk','1:snake-constrictor','1:snake-venomous','1:snake-venomous-giant','1:snake-venomous-giant+1d:snake-venomous','1d:wolf','1:wolf-dire','1:wolf-dire+1d:wolf'].map((v,i)=>[5*(i+1),v]),
 highlands:['1:bear','2:bear','1:bear-cave','1:cat-big','1d:cat-big','1:wildcat','1d:deer','2d:deer','1:dog','2d:dog','2d:goat','1:hawk','1:scorpion-giant','1:snake-constrictor','1:snake-venomous','1:snake-venomous-giant','1:snake-venomous-giant+1d:snake-venomous','1:spider-giant','1d:wolf','1:wolf-dire+1d:wolf'].map((v,i)=>[5*(i+1),v]),
 swamp:['1:bear','1d:crocodile','1d:crow-giant','1:monitor-lizard','2:monitor-lizard','1:snake-constrictor','1:snake-venomous','1:snake-venomous-giant','1:snake-venomous-giant+1d:snake-venomous','1:spider-giant'].map((v,i)=>[i+1,v])
};
const terrainLabels=[b('Обрыв','Cliff'),b('Открытая площадка','Flat'),b('Затопленный участок','Flooded'),b('Холмы','Hilly'),b('Камни','Rocky'),b('Руины','Ruin'),b('Редкая растительность','Thin growth'),b('Густая растительность','Thick growth'),b('Неустойчивый грунт','Unstable'),b('Водоём','Water feature')];
const terrainDistance=[3,6,4,4,4,4,3,2,4,4];
export const encounterHabitat=room=>{
 const pos=room.state.position;if(!pos)return 'plains';const key=pos.q+','+pos.r;
 const cell=room.cells?.get(key),layer=room.authorSave?.map?.crowsEnvironmentByHex;
 if(!cell)return 'plains';
 const coast=[...room.cells.values()].some(c=>c.water==='sea'&&Math.max(Math.abs(c.q-pos.q),Math.abs(c.r-pos.r),Math.abs((c.q-pos.q)+(c.r-pos.r)))===1);
 const traits=layer?.[key]??automaticCrowsEnvironment(cell.biome??'',cell.height??1,coast);
 return ['cold','desert','swamp','forest','coast','highlands','plains'].find(x=>traits.includes(x))??'plains';
};
const animalReaction=[[5,b('Спят','Asleep')],[10,b('Привязались к одному герою','Attached')],[15,b('Любопытны','Curious')],[20,b('Дерутся с кем-то','Embattled')],[25,b('Дружелюбны','Friendly')],[35,b('Испуганы','Frightened')],[45,b('Голодны','Hungry')],[50,b('Ранены','Injured')],[55,b('Играют','Playful')],[65,b('Что-то охраняют','Protective')],[70,b('Выслеживают','Stalking')],[80,b('Истощены от голода','Starved')],[90,b('Защищают территорию','Territorial')],[95,b('Ищут предмет','Treasure-seeking')],[100,b('Нападают','Violent')]];
// A null ID marks a documented hole in the printed table, not a fictional
// bestiary entry. Retain the die result as a GM decision rather than guessing.
const touchedProfiles=[
 [3,'alchemist'],[6,'archer-power-4'],[9,'archer-power-7'],[12,'archer-power-10'],
 [16,'blacksmith'],[18,'conjurer-power-2'],[20,'conjurer-power-5'],[22,'conjurer-power-8'],
 [25,'cultist-power-4'],[28,'cultist-power-7'],[29,null],[32,'cultist-power-10'],
 [34,'elementalist-power-4'],[36,'elementalist-power-7'],[38,'elementalist-power-10'],
 [41,'enchanter'],[45,'guide'],[47,'illusionist-power-2'],[49,'illusionist-power-5'],
 [51,'illusionist-power-8'],[53,'priest-power-2'],[55,'priest-power-5'],[57,'priest-power-8'],
 [60,'sage-power-3'],[63,'sage-power-6'],[66,'thief-power-3'],[69,'thief-power-6'],[72,'thief-power-9'],
 [74,'transmuter-power-2'],[76,'transmuter-power-5'],[78,'transmuter-power-8'],[82,'trapper'],
 [85,'warrior-pike-power-4'],[88,'warrior-pike-power-7'],[91,'warrior-pike-power-10'],
 [94,'warrior-sword-power-4'],[97,'warrior-sword-power-7'],[100,'warrior-sword-power-10']
];
const travelerProfiles=[
 [3,'alchemist'],[6,'archer-power-4'],[9,'archer-power-7'],[12,'archer-power-10'],
 [15,'blacksmith'],[24,'commoner'],[26,'conjurer-power-2'],[28,'conjurer-power-5'],[30,'conjurer-power-8'],
 [32,'elementalist-power-4'],[34,'elementalist-power-7'],[36,'elementalist-power-10'],
 [39,'enchanter'],[44,'guide'],[46,'illusionist-power-2'],[48,'illusionist-power-5'],
 [50,'illusionist-power-8'],[52,'priest-power-2'],[54,'priest-power-5'],[56,'priest-power-8'],
 [59,'sage-power-3'],[62,'sage-power-6'],[65,'thief-power-3'],[68,'thief-power-6'],[71,'thief-power-9'],
 [73,'transmuter-power-2'],[75,'transmuter-power-5'],[77,'transmuter-power-8'],[82,'trapper'],
 [85,'warrior-pike-power-4'],[88,'warrior-pike-power-7'],[91,'warrior-pike-power-10'],
 [94,'warrior-sword-power-4'],[97,'warrior-sword-power-7'],[100,'warrior-sword-power-10']
];
const guardProfiles=[
 [10,'archer-power-4'],[20,'archer-power-7'],[30,null], // printed Archer (Power 8) has no matching PT3 profile
 [33,'elementalist-power-4'],[37,'elementalist-power-7'],[40,'elementalist-power-10'],
 [50,'warrior-pike-power-4'],[60,'warrior-pike-power-7'],[70,'warrior-pike-power-10'],
 [80,'warrior-sword-power-4'],[90,'warrior-sword-power-7'],[100,'warrior-sword-power-10']
];
const touchedReactions=[
 [10,b('Разбойники требуют 10d10 × 10 gc; атакуют при отказе, если считают себя сильнее.','Bandits demand 10d10 × 10 gc; fight on refusal if confident.')],
 [14,b('Людоеды: при численном перевесе нападают; иначе притворяются путниками.','Cannibals attack if they outnumber the party; otherwise feign friendship.')],
 [18,b('Соперники предлагают пари в состязании; победитель получает вещь проигравшего.','Contest challenge: winner may claim an item from the loser.')],
 [22,b('Жестокие люди: 50% — мучают пленника; иначе ищут возможность похищения.','Cruel group: 50% chance of a captive; otherwise seek an abduction.')],
 [32,b('Культ некроманта: обмен услуг и имущества на книги некромантии, попытка обращения.','Necromantic cult: trade goods and favors for necromancy books, seek converts.')],
 [36,b('Ненавистники богов: враждебны религиозным героям; могут помочь единомышленникам.','God-haters oppose religious PCs; might aid allies of their view.')],
 [40,b('Лжецы: выдумывают слухи и пытаются заманить в опасное место.','Deceivers invent rumors and attempt to lure PCs into trouble.')],
 [44,b('Отчаявшиеся: сопротивляются угрозам и попыткам утешения.','Despondent group resists threats and offers of consolation.')],
 [48,b('Разрушители провоцируют конфликт; можно направить их гнев на другую цель.','Destructive group provokes a fight; might be redirected to another target.')],
 [52,b('Хвастуны зовут за сокровищами, но оставят героев в опасности.','Braggarts propose treasure hunting but leave PCs in danger.')],
 [56,b('Жадные люди попрошайничают у сильных и грабят слабых.','Greedy group begs from the strong and bullies the weak.')],
 [60,b('Ищущие знания: просят книгу или беседу; могут задержать на день и похитить знатока.','Lore seekers want a book or conversation; may delay travel for a day or take an expert captive.')],
 [64,b('Охотники на магов ищут носителей книг заклинаний и пытаются их изолировать.','Mage hunters target spellbook bearers and try to isolate them.')],
 [68,b('Ненавистники чудовищ зовут в ближайшее логово и бросаются в бой без плана.','Monster-haters ask for help at a nearby lair and rush into battle.')],
 [72,b('Почитатели чудовищ заманивают в близкое логово слухами или криками о помощи.','Monster devotees lure PCs to a nearby lair with rumors or calls for help.')],
 [76,b('Вялые: просятся в отряд, скорость −1 гекс/день до деревни. Если бросить их после обещания помочь — следующая встреча в пути с ними.','Sluggish group asks to join; travel −1 hex/day until village. If abandoned, the next outdoor encounter is with them.')],
 [80,b('Подозрительные: быстро теряют доверие, отступают от сильных или следуют за слабыми.','Suspicious group loses trust quickly, retreats from strong PCs or follows weaker ones.')],
 [84,b('Воры пытаются завязать дружбу, чтобы затем украсть ценные вещи.','Thieves befriend PCs and look for a chance to steal valuables.')],
 [88,b('Тиран требует присяги; сопротивление влечёт плен, согласие — поручение и будущий отчёт.','Tyrant demands fealty; refusal risks captivity, acceptance brings a task and later audit.')],
 [92,b('Тщеславные оценивают внешний вид; могут насильно попытаться вымыть грязных.','Vain group judges appearance; may force dirty PCs to bathe.')],
 [96,b('Агрессивные люди нападают и предлагают пощадить остальных за одну жертву.','Violent group attacks and offers to spare the others for one sacrifice.')],
 [100,b('Искажённые Вороны предложат совместный рейд, но намерены предать союзников внутри логова.','Corrupted Crows propose a joint raid but intend betrayal inside the dungeon.')]
];
const institutions=[
 {...b('Алхимик','Alchemist'),id:'alchemist'},
 {...b('Кузнец','Blacksmith'),id:'blacksmith'},
 {...b('Книготорговец','Bookseller'),id:'sage-power-6'},
 {...b('Зачарователь','Enchanter'),id:null}, // omitted from the printed Merchant NPC table
 {...b('Торговая лавка','General store'),id:'commoner'}
];
const rollInstitution=(roll)=>{
 if(roll>=99)return null;
 const i=Math.floor((roll-1)/20),sub=roll-i*20;
 return {index:i,level:sub<=10?1:sub<=15?2:sub<=18?3:4};
};
// The 99–100 branch needs two *different consecutive* outcomes. A bounded
// reroll keeps a malicious or constant RNG from hanging the master client's UI.
function merchantInstitutions(r){
 const first=rollInstitution(d(1,100,r));if(first)return [first];
 let previous;
 for(let attempt=0;attempt<100;attempt++){
  const next=rollInstitution(d(1,100,r));if(!next)continue;
  if(previous&&next.index!==previous.index)return [previous,next];
  previous=next;
 }
 return [];
}
function rollProfiles(n,table,r){
 const entries=[],unknown=[];
 for(let i=0;i<n;i++){
  const die=d(1,100,r),id=choice(table,die);
  if(id&&profile.has(id))entries.push(actor(id,1));else unknown.push(die);
 }
 return {entries,unknown};
}
function aggregateActors(entries){
 const amounts=new Map();
 for(const {id,n} of entries)amounts.set(id,(amounts.get(id)??0)+n);
 return [...amounts].map(([id,n])=>actor(id,n));
}
const compactGroup=(entries,lang)=>aggregateActors(entries).map(({id,n})=>{
 const name=(profile.get(id)?.name?.[lang]??id).replace(/ \((?:мощь|Power) (\d+)\)/,' P$1')
  .replace(/^Воин с мечом/,'Мечник').replace(/^Воин с пикой/,'Копейщик')
  .replace(/^Warrior, Sword/,'Swordsman').replace(/^Warrior, Pike/,'Pikeman');
 return (n>1?n+'×':'')+name;
}).join(', ');
const unknownProfiles=(unknown,ru,what)=>{
 if(!unknown.length)return '';
 const counts=new Map();
 for(const roll of unknown)counts.set(roll,(counts.get(roll)??0)+1);
 const rolls=[...counts].map(([roll,n])=>n===1?String(roll):roll+'×'+n).join(',');
 return ru?' · '+what+' ('+rolls+'): мастер выбирает профиль':' · '+what+' ('+rolls+'): GM chooses profile';
};
function detailedResult(entries,summary,detail=b('','')){
 const actors=aggregateActors(entries);
 const composed=lang=>{
  const head=summary[lang],rest=detail[lang];
  const full=head+(rest?' · '+rest:'');
  if(full.length<=500)return full;
  // Known composition remains available to battle preparation even when the
  // detailed prompt needs compacting; avoid losing the descriptive rules.
  const limit=500-rest.length-3;
  const note=lang==='ru'?'… (полный состав в подготовке боя)':'… (full lineup in battle prep)';
  if(limit>note.length)return head.slice(0,limit-note.length)+note+' · '+rest;
  return full.slice(0,498)+'…';
 };
 const result={ru:composed('ru'),en:composed('en')};
 // Existing saves bound per-profile counts to 100. Large groups cannot fit in
 // battle anyway; signal that the GM must stage them manually, never truncate actors.
 if(actors.some(x=>x.n>100)){
  result.ru=('Большая группа: состав вручную · '+result.ru).slice(0,500);
  result.en=('Very large group: stage manually · '+result.en).slice(0,500);
 }else if(actors.length)result.actors=actors;
 return result;
}
const battleTerrain=(r)=>{
 const terr=d(1,10,r)-1,dist=d(terrainDistance[terr],6,r),place=terrainLabels[terr];
 return b(place.ru+', '+dist+' кл.',place.en+', '+dist+' sq.');
};
function rollAnimals(room,r,option){
 const habitat=Object.hasOwn(animals,option??'')?option:encounterHabitat(room),table=animals[habitat],str=choice(table,d(1,table.at(-1)[0],r));
 return str.split('+').map(part=>{const [amount,id]=part.split(':');return actor(id,amount.endsWith('d')?d(Number(amount[0]),6,r):Number(amount));});
}
const reward=(r)=>{
 switch(d(1,6,r)){
 case 1:return b('нет','none');
 case 2:return b('полезные сведения о ближайшей точке','useful local information');
 case 3:{const cash=d(1,6,r)*100;return b(cash+' gc',cash+' gc');}
 case 4:{const cash=d(2,10,r)*100;return b(cash+' gc',cash+' gc');}
 case 5:return {...b('малое сокровище','minor treasure'),treasureReward:'minor'};
 case 6:return {...b('большое сокровище','major treasure'),treasureReward:'major'};
 }
};
const weatherDetails={
 blizzard:b('Метель: −2 гекса/день; без зимней одежды каждый час вне укрытия Сила RR I/II/III: 4d6/3d6/2d6 P. −2 за каждую предыдущую проверку до тепла/одежды или смены погоды. Проводник, разведчики, следопыты: двойная помеха.','Blizzard: −2 hex/day; each hour outside without winter gear, STR RR I/II/III: 4d6/3d6/2d6 P. −2 per prior check until shelter/gear/weather change. Guides, scouts, trackers: double bane.'),
 coldSnap:b('Похолодание: без зимней одежды каждый час вне укрытия Сила RR I/II/III: 3d6/2d6/1d6 P. −2 за каждую предыдущую проверку до тепла/одежды или смены погоды.','Cold snap: each hour outside without winter gear, STR RR I/II/III: 3d6/2d6/1d6 P. −2 per prior check until shelter/gear/weather change.'),
 heatWave:b('Жара: при пути >2 гексов/день Сила RR I/II/III: 2d6/1d6/0 P.','Heat wave: after >2 hex/day, STR RR I/II/III: 2d6/1d6/0 P.'),
 rain:b('Дождь: −1 гекс/день. Несущие рационы, Разум I/II/III: плесень −(1d6+1)/−1/0 рационов.','Rain: −1 hex/day. Ration carriers Mind I/II/III: spoilage −(1d6+1)/−1/0 rations.'),
 sandstorm:b('Песчаная буря: −2 гекса/день. Двойная помеха к ролям указана рядом с ней в тексте, но названо слово «метель»; эффект ролей уточняет мастер.','Sandstorm: −2 hex/day. Double bane for roles is listed here but refers to “blizzard”; GM decides that ambiguous modifier.'),
 thunderstorm:b('Гроза: −2 гекса/день. Несущие рационы, Разум I/II/III: −2d6/−1d6/0 рационов. Помеха проводнику, разведчикам и следопытам.','Thunderstorm: −2 hex/day. Ration carriers Mind I/II/III: −2d6/−1d6/0 rations. Bane for guides, scouts, trackers.')
};
const weatherPair=(i)=>i==='winter'?['blizzard','coldSnap']:i==='desert'?['heatWave','sandstorm']:i==='summer'?['heatWave','thunderstorm']:['rain','thunderstorm'];
function weatherEncounter(room,r){
 const roll=d(1,2,r)-1;
 // Calendar season/climate is an explicit GM world decision, not inferred from
 // real-world month numbers or the party's terrain.
 const season=room.calendar?.climate;
 if(!season){
  const weatherClimates=['winter','spring','summer','desert'].map(climate=>({climate,weather:weatherPair(climate)[roll]}));
  const options=[...new Set(weatherClimates.map(row=>row.weather))];
  return {...b('24 ч · Выберите сезон или климат для уже выполненного броска.','24 h · Choose a season or climate for the existing roll.'),weatherOptions:options,weatherClimates};
 }
 const result=weatherPair(season)[roll],w=weatherDetails[result];
 return {...b(w.ru+' · 24 ч.',w.en+' · 24 h.'),weatherOptions:[result],weatherAuto:true};
}
function merchantEncounter(room,r){
 const active=(room.heroCards??[]).filter(c=>!c.archived&&!room.expedition?.profiles?.find(p=>p.id===c.id)?.away).length;
 // Interpret member of party as active character/hireling cards, not pets.
 const guards=d(active,6,r),shops=merchantInstitutions(r),price=d(1,10,r)*10;
 const guard=rollProfiles(guards,guardProfiles,r),entries=[...guard.entries];
 // For two institutions the GM chooses which stat block is used, not two merchants.
 let merchant=b('Профиль торговца выбирает мастер','GM chooses merchant profile');
 if(shops.length===1&&institutions[shops[0].index].id){
  const id=institutions[shops[0].index].id;entries.push(actor(id,1));
  merchant=b(profile.get(id).name.ru,profile.get(id).name.en);
 }
 const shop=(lang)=>shops.length?shops.map(({index,level})=>institutions[index][lang]+' '+(lang==='ru'?'ур. ':'Lv ')+level).join(' + '):(lang==='ru'?'2 разных учреждения и уровни — выбор мастера':'2 different institutions/levels — GM chooses');
 const summary=b(shop('ru')+' · '+merchant.ru+' · охрана '+guards+(guard.entries.length?' ('+compactGroup(guard.entries,'ru')+')':'')+unknownProfiles(guard.unknown,true,'Лучник мощи 8'),
 shop('en')+' · '+merchant.en+' · guards '+guards+(guard.entries.length?' ('+compactGroup(guard.entries,'en')+')':'')+unknownProfiles(guard.unknown,false,'Archer Power 8'));
 return detailedResult(entries,summary,b('Торговец покупает за '+price+'% стоимости.','Merchant buys goods at '+price+'% of value.'));
}
function touchedEncounter(room,r){
 const n=d(1,6,r),people=rollProfiles(n,touchedProfiles,r),die=d(1,100,r),reaction=choice(touchedReactions,die),terrain=battleTerrain(r);
 const demand=die<=10?d(10,10,r)*10:undefined;
 const hint=b(reaction.ru+(demand?' (требование '+demand+' gc)':'')+' · '+terrain.ru,reaction.en+(demand?' (demand '+demand+' gc)':'')+' · '+terrain.en);
 return detailedResult(people.entries,b('Миазменные ×'+n+' · '+compactGroup(people.entries,'ru')+unknownProfiles(people.unknown,true,'Пробел таблицы d100'), 'Miasma-touched ×'+n+' · '+compactGroup(people.entries,'en')+unknownProfiles(people.unknown,false,'Table gap d100')),hint);
}
function travelerEncounter(room,r,option){
 const n=d(1,10,r),people=rollProfiles(n,travelerProfiles,r),entries=[...people.entries],die=d(1,10,r);
 let hint,pay=false,treasureReward;
 switch(die){
 case 1:{
  const prey=rollAnimals(room,r,option);
  // Source specifies an animal. Where the habitat roll yields multiple species,
  // retain the possible quarry in prose and let the GM choose one.
  const species=[...new Set(prey.map(x=>x.id))],name=lang=>species.map(id=>profile.get(id).name[lang]).join(' / ');
  if(species.length===1)entries.push(actor(species[0],1));
  hint=b('Охота: '+name('ru')+(species.length>1?' (мастер выбирает одну добычу)':'')+'; помощь вознаграждается.','Hunt: '+name('en')+(species.length>1?' (GM chooses one quarry)':'')+'; aid earns a reward.');pay=true;break;
 }
 case 2:{
  const enemies=d(2,6,r),foes=rollProfiles(enemies,touchedProfiles,r),kind=Math.ceil(d(1,6,r)/2)-1;
  const kinds=[b('разбойники','bandits'),b('людоеды','cannibals'),b('культисты','cultists')];
  entries.push(...foes.entries);
  hint=b('Бой: '+enemies+' миазменных ('+kinds[kind].ru+') · '+compactGroup(foes.entries,'ru')+unknownProfiles(foes.unknown,true,'Пробел таблицы d100')+'; спасение вознаграждается.','Battle: '+enemies+' touched ('+kinds[kind].en+') · '+compactGroup(foes.entries,'en')+unknownProfiles(foes.unknown,false,'Table gap d100')+'; rescue earns a reward.');pay=true;break;
 }
 case 3:hint=b('Лагерь: если подружиться, делятся едой — не нужны рационы в следующий отдых; иначе просят уйти.','Camping: friendly PCs share a meal, no rations at next rest; otherwise asked to leave.');break;
 case 4:{
  const attitude=Math.ceil(d(1,6,r)/2)-1;
  hint=[b('Вороны идут в логово и предлагают совместный рейд.','Other Crows head to a dungeon and offer a joint raid.'),b('Недоверчивые Вороны при добром отношении делятся полезными сведениями о ближайшей точке.','Wary Crows share useful local lore if treated kindly.'),b('Вороны считают отряд конкурентами и планируют забрать их имущество.','Rival Crows treat PCs as competitors and plot to take their gear.')][attitude];break;
 }
 case 5:{const wounds=d(1,6,r);hint=b('Ранение: '+wounds+' ран и повреждённая нога у одного или нескольких; помощь лечением или транспортом вознаграждается.','Injury: '+wounds+' wounds and an injured leg for one or more; healing or transport earns a reward.');pay=true;break;}
 case 6:hint=b('Заблудились: потратить день на помощь с ориентированием.','Lost: spend a day helping with navigation.');pay=true;break;
 case 7:hint=b('Просят охрану до ближайшей деревни.','Escort requested to nearest village.');pay=true;break;
 case 8:{
  if(families.includes(option)){
   const str=choice(monsterWeights,d(1,100,r));
   const foes=str.split('+').map(part=>actor(option+'-'+part.at(-1).toLowerCase(),part.includes('d')?d(Number(part[0]),6,r):Number(part[0])));
   entries.push(...foes);
   hint=b('Погоня чудовищ: '+compactGroup(foes,'ru')+'; путники сбегут при вмешательстве.','Monsters pursuing: '+compactGroup(foes,'en')+'; travelers flee if PCs intervene.');
  }else hint=b('Погоня чудовищ: мастер бросает состав из таблицы ближайшего логова; при вмешательстве путники сбегут.','Monster pursuit: GM rolls nearest dungeon family; travelers flee if PCs intervene.');
  break;
 }
 case 9:{const days=d(1,6,r);hint=b('Голодают: просят запас на '+days+' дн. для всей группы.','Starving: request '+days+' days of food for the group.');pay=true;break;}
 case 10:hint=b('Поиск сокровищ: ищут конкретную вещь (мастер выбирает, возможны большие сокровища); помощь и передача вознаграждаются.','Treasure hunt: one specific item (GM chooses, possibly major treasure); aid and handover earn a reward.');pay=true;break;
 }
 if(pay){const prize=reward(r);treasureReward=prize.treasureReward;hint=b(hint.ru+' · За помощь: '+prize.ru+'.',hint.en+' · Reward if helped: '+prize.en+'.');}
 const terrain=battleTerrain(r);hint=b(hint.ru+' · '+terrain.ru,hint.en+' · '+terrain.en);
 return {...detailedResult(entries,b('Путники ×'+n+' (осторожны до доброго отношения) · '+compactGroup(people.entries,'ru'),'Travelers ×'+n+' (wary until shown kindness) · '+compactGroup(people.entries,'en')),hint),...(treasureReward&&{treasureReward})};
}
function creatureResult(entries,behavior,r){
 const terr=d(1,10,r)-1,dist=d(terrainDistance[terr],6,r),place=terrainLabels[terr];
 return {ru:group(entries,'ru')+' · '+behavior.ru+' · '+place.ru+', '+dist+' кл.',en:group(entries,'en')+' · '+behavior.en+' · '+place.en+', '+dist+' sq.',actors:entries};
}
export function generateTravelEncounter(room,category,r=Math.random,option){
 if(category==='animal'){
  const entries=rollAnimals(room,r,option);
  return creatureResult(entries,choice(animalReaction,d(1,100,r)),r);
 }
 if(category==='monster'||category==='nearby'){
  if(category==='nearby'&&!families.includes(option))return b('Выберите тип ближайшего логова; затем бросьте состав встречи.','Choose the nearest dungeon family, then roll its encounter.');
  const family=families.includes(option)?option:families[Math.floor((d(1,10,r)-1)/2)],str=choice(monsterWeights,d(1,100,r));
  const entries=str.split('+').map(part=>actor(family+'-'+part.at(-1).toLowerCase(),part.includes('d')?d(Number(part[0]),6,r):Number(part[0])));
  return creatureResult(entries,choice(monsterBehaviors,d(1,100,r)),r);
 }
 if(category==='weather')return weatherEncounter(room,r);
 if(category==='strong')return b('24 ч сильной Миазмы, если путь проходит через Миазму: непрозрачный туман, помеха сопротивлению и ролям проводника, разведчиков, следопытов. Потерявшихся переносит на 1d10 гексов в направлении мастера. Если весь день под защитой маяка — встречи нет.','Strong Miasma for 24 h if traveling through Miasma: opaque fog, bane to resistance and guide/scout/tracker tests. Lost party shifts 1d10 hexes in a GM-chosen direction. No encounter if protected by beacon all day.');
 if(category==='merchant')return merchantEncounter(room,r);
 if(category==='touched')return touchedEncounter(room,r);
 if(category==='traveler')return travelerEncounter(room,r,option);
 return b('Мастер определяет встречу','GM determines encounter');
}
