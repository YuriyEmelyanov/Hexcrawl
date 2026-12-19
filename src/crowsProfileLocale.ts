import {backgrounds} from './crowsPT3.ts';
import type {Crow} from './crowsHero.ts';

const fields = ['background','trait','skills','feature','relationship','benefit'] as const;
export const generatedProfileMask = (1 << fields.length) - 1;
export function generatedProfileBit(field:string) {
 const index=fields.indexOf(field as typeof fields[number]);
 return index<0?0:1<<index;
}

export const crowFeatures = [
 ['Red streak','Рыжая прядь'],['Raspy voice','Хриплый голос'],['Dimpled chin','Ямочка на подбородке']
];
export const crowRelationships = [['Friend','Друг'],['Relative','Родня'],['Mentor','Наставник']];
export const crowBenefits = [
 ['Animal Lover','Любитель животных'],['Caretaker','Опекун'],['Concerned','Неравнодушный'],['Crafty','Умелец'],
 ['Foodie','Гурман'],['Magic Enthusiast','Любитель магии'],['Money Bags','Богач'],
 ['Monster Collector','Коллекционер чудовищ'],['Rival','Соперник'],['Smarty Pants','Умник']
];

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
const ruSkills: Record<string,string> = {
 Alchemy:'Алхимия', Alteration:'Преобразование', Athletics:'Атлетика', Bashing:'Дробящие удары',
 Benefaction:'Помощь', Blacksmithing:'Кузнечное дело', Bow:'Стрельба из лука', Chopping:'Рубка',
 Conjuration:'Призывание', Elemental:'Стихии', Enchanting:'Зачарование', Endurance:'Стойкость',
 Gymnastics:'Акробатика', 'Handle Pet':'Уход за питомцами', 'Historical Lore':'История', Illusion:'Иллюзия',
 Lift:'Подъём тяжестей', 'Magic Lore':'Знание магии', 'Magical Lore':'Знание магии', 'Monster Lore':'Знание чудовищ',
 'Nature Lore':'Знание природы', Navigate:'Ориентирование', Necromancy:'Некромантия', 'Religious Lore':'Знание религии',
 Search:'Поиск', Slashing:'Рубящие удары', Stabbing:'Колющие удары', Stealth:'Скрытность', Thievery:'Воровство', Unarmed:'Рукопашная'
};
export function localCrowProfile(crow:Crow|undefined, field:string, ru:boolean) {
 const raw=crow?.[field];
 if(typeof raw!=='string'||!((crow?.generatedText??0)&generatedProfileBit(field)))return raw;
 if(field==='feature'||field==='relationship'||field==='benefit'){
  const source=field==='feature'?crowFeatures:field==='relationship'?crowRelationships:crowBenefits;
  return source.find(pair=>pair.includes(raw))?.[ru?1:0]??raw;
 }
 const [a,b]=crow?.rolls??[];
 const index=6*(a-1)+b-1, row=backgrounds[index];
 if(!row)return raw;
 if(field==='background'&&raw===row.name)return ru?ruBackgrounds[index]?.[0]??raw:raw;
 if(field==='trait'&&raw===row.trait)return ru?ruBackgrounds[index]?.[1]??raw:raw;
 if(field==='skills'&&raw===row.skills&&ru)return raw.split(',').map(term=>ruSkills[term.trim()]??term.trim()).join(', ');
 return raw;
}
export function keepCrowProfileSource(previous:Crow|undefined,next:Crow,edited:Iterable<string>){
 let mask=previous?.generatedText??0;
 for(const field of edited)mask &= ~generatedProfileBit(field);
 if(mask)next.generatedText=mask;
 else delete next.generatedText;
}
