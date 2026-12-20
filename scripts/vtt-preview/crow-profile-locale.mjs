import {backgrounds,crowExpertise,crowExpertiseParts,crowNpcBenefit} from './crow-pt3.mjs';

const fields = ['background','trait','skills','feature','relationship','benefit'];
export const generatedProfileMask = (1 << fields.length) - 1;
export function generatedProfileBit(field) {
 const index=fields.indexOf(field);
 return index<0?0:1<<index;
}

export const crowFeatures = [
 ['Red streak','Рыжая прядь'],['Raspy voice','Хриплый голос'],['Dimpled chin','Ямочка на подбородке']
];
export const crowRelationships = [['Friend','Друг'],['Relative','Родня'],['Mentor','Наставник']];
// Short interface labels aligned with the immutable PT3 background-roll table.
const ruBackgrounds = [
 ['Послушник Садовника','Чары: Перенос материала'],['Послушник Целителя','Помощь: Усиленное исцеление'],
 ['Послушник Кузнеца','Чары: Руки вместо инструментов'],['Послушник Троих','Некромантия: Поглощение души'],
 ['Послушник Воина','Помощь: Первая помощь'],['Алхимик','Алхимия: Полуночное масло'],
 ['Ученик мага','Преобразование: Камень преобразования'],['Лучник','Стрельба: В упор'],['Убийца','Воровство: Перехват инициативы'],
 ['Нищий','Рычаг: Больше за меньшее'],['Кузнец','Кузнечное дело: Двойная польза'],['Телохранитель','Броня: Подставить руку'],
 ['Картограф','Путешествие: Ориентирование'],['Призыватель','Призывание: Прыжок'],['Повар','Лагерь: Сытная еда'],
 ['Дуэлянт','Рубящие удары: Искусство клинка'],['Артист','Лагерь: Песня отдыха'],['Палач','Рубка: Срубить с ног'],
 ['Фермер','Питомцы: Верный друг'],['Гладиатор','Колющие удары: Вогнать остриё'],['Охотник','Путешествие: Добытчик'],
 ['Гидромант','Стихии: Водяной щит'],['Иллюзионист','Иллюзия: Стойкая иллюзия'],['Керауномант','Стихии: Метнуть бурю'],
 ['Рыцарь','Рубящие удары: Фехтование'],['Торговец','Лагерь: Осмотр снаряжения'],['Шахтёр','Рычаг: Долгий свет'],
 ['Дворянин','Репутация: Позвать папу'],['Кулачный боец','Рукопашная: Мощный удар'],['Пиромант','Стихии: Гори ярче'],
 ['Мудрец','Знания: Зубрёжка'],['Солдат','Броня: Стойкость'],['Вор','Воровство: Скрытность'],
 ['Мастер на все руки','Знания: Подручное снаряжение'],['Преобразователь','Преобразование: Стойкое преобразование'],
 ['Деревенский страж','Броня: Стоять твёрдо']
];
export const crowRuleFields=Object.freeze(['background','trait','skills','benefit']);
export const crowStarterRuleId=(family,first,second)=>`crow-pt3-${family}-${first}${second}`;
export function crowRuleLabel(field,id,ru) {
 if(typeof id!=='string'||!id)return;
 if(field==='skills')return crowExpertise(id)?.id===id?crowExpertise(id).label[ru?'ru':'en']:undefined;
 if(field==='benefit')return crowNpcBenefit(id)?.id===id?crowNpcBenefit(id).label[ru?'ru':'en']:undefined;
 const pair=typeof id==='string'&&/^crow-pt3-(background|starter-trait)-([1-6])([1-6])$/.exec(id);
 if(!pair||pair[1]!==({background:'background',trait:'starter-trait'})[field])return;
 const index=6*(Number(pair[2])-1)+Number(pair[3])-1;
 return field==='background'?(ru?ruBackgrounds[index][0]:backgrounds[index].name):(ru?ruBackgrounds[index][1]:backgrounds[index].trait);
}
export function readCrowRuleIds(field,ids,raw) {
 if(!crowRuleFields.includes(field)||!Array.isArray(ids)||!ids.length||ids.length>(field==='skills'?29:1)||
    new Set(ids).size!==ids.length||typeof raw!=='string')return null;
 const labels=field==='skills'?raw.split(',').map(part=>part.trim()):[raw];
 if(ids.some(id=>typeof id!=='string'||!labels.includes(crowRuleLabel(field,id,false))))return null;
 return [...ids];
}
export function localCrowProfile(crow, field, ru) {
 const raw=crow?.[field];
 const picked=crow?.rules?.[field];
 if(ru&&picked?.length&&typeof raw==='string'){
  if(field!=='skills')return crowRuleLabel(field,picked[0],true)??raw;
  const labels=new Map(picked.map(id=>[crowRuleLabel(field,id,false),crowRuleLabel(field,id,true)]));
  return raw.split(',').map(part=>{const word=part.trim();return labels.has(word)?part.replace(word,labels.get(word)):part;}).join(',');
 }
 if(typeof raw!=='string'||!((crow?.generatedText??0)&generatedProfileBit(field)))return raw;
 if(field==='benefit')return crowNpcBenefit(raw)?.label[ru?'ru':'en']??raw;
 if(field==='feature'||field==='relationship'){
  const source=field==='feature'?crowFeatures:crowRelationships;
  return source.find(pair=>pair.includes(raw))?.[ru?1:0]??raw;
 }
 const [a,b]=crow?.rolls??[];
 const index=6*(a-1)+b-1, row=backgrounds[index];
 if(!row)return raw;
 if(field==='background'&&raw===row.name)return ru?ruBackgrounds[index]?.[0]??raw:raw;
 if(field==='trait'&&raw===row.trait)return ru?ruBackgrounds[index]?.[1]??raw:raw;
 if(field==='skills'&&(raw===row.skills||raw===row.canonicalSkills)&&ru)
  return crowExpertiseParts(raw).map(part=>part.entry?.label.ru??part.raw).join(', ');
 return raw;
}
export function keepCrowProfileSource(previous,next,edited){
 let mask=previous?.generatedText??0;
 for(const field of edited)mask &= ~generatedProfileBit(field);
 if(mask)next.generatedText=mask;
 else delete next.generatedText;
}
