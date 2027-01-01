import {crowPT3BaseItemById,crowPT3LooseGoldItem} from './crow-pt3-base-items.mjs';
import {crowPT3ItemText} from './crow-reference-catalog.mjs';
import {crowItemView,createCrowItemIcon} from './crow-item-catalogue.mjs';
import {crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {crowPT3ItemNotes} from './crow-pt3-item-notes.mjs';

// Descriptive flavor only: these phrases never derive from Crows rules.
const classicKindDescriptions = {
  weapon: ['Оружие для боя.', 'A weapon for use in combat.'],
  armor: ['Доспех, который носят поверх одежды.', 'Armor worn over clothing.'],
  shield: ['Ручной щит для прикрытия в бою.', 'A handheld shield for cover.'],
  ammunition: ['Боеприпасы для подходящего оружия.', 'Ammunition for a suitable weapon.'],
  alchemy: ['Алхимический состав в походной ёмкости.', 'An alchemical preparation in a portable container.'],
  supply: ['Расходный припас для путешествия.', 'An expendable travel supply.'],
  light: ['Переносной источник света.', 'A portable source of light.'],
  book: ['Книга для чтения и справок.', 'A book to read and consult.'],
  money: ['Деньги или принадлежность для их хранения.', 'Money or a way to carry it.'],
  magic: ['Предмет, которому приписывают магические свойства.', 'An object said to have magical properties.'],
  wearable: ['Предмет экипировки, который можно носить.', 'A piece of equipment that can be worn.'],
  treasure: ['Ценность, которую можно сохранить, обменять или продать.', 'A valuable to keep, trade, or sell.'],
  materials: ['Материал для изготовления или ремонта вещей.', 'A material for making or repairing things.'],
  placeholder: ['Заготовка для ещё не определённого предмета.', 'A placeholder for an item not yet defined.'],
  spellbook: ['Гримуар с указанным заклинанием.', 'A grimoire for the named spell.'],
  gear: ['Снаряжение для похода и повседневных задач.', 'Equipment for travel and everyday tasks.']
};
const classicItemDescriptions = {
  'crow-pt3-item-heavy-armor': ['Тяжёлый доспех, закрывающий большую часть тела.', 'Heavy armor that covers most of the body.'],
  'crow-pt3-item-sword': ['Одноручный клинок с гардой.', 'A one-handed blade with a crossguard.'],
  'crow-pt3-item-knife': ['Короткий клинок для работы и ближнего боя.', 'A short blade for work and close combat.'],
  'crow-pt3-item-rope': ['Моток верёвки для подъёма или крепления груза.', 'A coil of rope for climbing or securing gear.'],
  'crow-pt3-item-spellbook-minor-healing': ['Гримуар о простой исцеляющей магии.', 'A grimoire about simple healing magic.']
};

// The reference projection does not own, seed, or mutate room inventory. Keep
// canonical item IDs common to the Compendium and the inventory picker.
export function compendiumItem(id, mode, language) {
  const item = crowPT3BaseItemById(id);
  if (!item || mode==='classic'&&item.id===crowPT3LooseGoldItem.id) return;
  const ru = language === 'ru';
  const display = crowItemView({gear:{itemId:item.id}}, ru);
  const title = item[language];
  const art = () => createCrowItemIcon(display);
  if (mode === 'classic') {
    const action = item.kind === 'weapon' ? (ru ? 'Атаковать' : 'Attack')
      : item.kind === 'armor' || item.kind === 'wearable' ? (ru ? 'Надеть' : 'Wear')
      : item.kind === 'spellbook' ? (ru ? 'Прочитать заклинание' : 'Cast a spell') : undefined;
    const description = (classicItemDescriptions[item.id] ?? classicKindDescriptions[item.kind] ?? classicKindDescriptions.gear)[ru ? 0 : 1];
    return {id:item.id, title, type:display.type, art, description, fields:action ? [action] : []};
  }
  const stat = crowPT3ItemText(item, language).split(' · ').slice(2);
  const weapon = crowWeaponRecipe({itemId:item.id});
  const notes = crowPT3ItemNotes[item.id]?.[language];
  const brief = item.brief?.[ru ? 0 : 1];
  const fields = stat.filter(field => notes?.effect && item.kind !== 'armor' ? field !== brief : true);
  if (notes?.effect) fields.push(notes.effect);
  if (notes?.tiers?.length) fields.push(...notes.tiers.map((effect,index) =>
    (ru ? 'Ступень ' : 'Tier ') + (['I','II','III'][index] ?? String(index + 1)) + ': ' + effect));
  if (notes?.duration) fields.push((ru ? 'Длительность: ' : 'Duration: ') + notes.duration);
  if (weapon && display.short) fields.push(display.short);
  if (weapon?.quality === 'brutal') fields.push(ru ? 'Крит: двойной урон' : 'Critical hit: double damage');
  if (weapon?.quality === 'dismember') fields.push(ru ? 'Крит: увечье' : 'Critical hit: dismember');
  if (weapon?.reload) fields.push(ru ? 'Требует перезарядки' : 'Requires reloading');
  return {id:item.id, title, type:display.type, art, fields};
}

export function createCompendiumItemDetail(id, mode, language) {
  const card = compendiumItem(id,mode,language);
  if (!card) return;
  const article = document.createElement('article');
  article.dataset.compendiumItemId = card.id;
  const header = document.createElement('div');
  header.className = 'vtt-compendium-item-heading';
  const title = document.createElement('h3');
  title.textContent = card.title;
  header.append(card.art(), title);
  const type = document.createElement('p');
  type.textContent = card.type;
  article.append(header,type);
  if (card.description) {
    const paragraph = document.createElement('p');
    paragraph.dataset.compendiumItemDescription = '';
    paragraph.textContent = card.description;
    article.append(paragraph);
  }
  const info = document.createElement('ul');
  for (const field of card.fields) {
    const line = document.createElement('li');
    line.textContent = field;
    info.append(line);
  }
  if (card.fields.length) article.append(info);
  return article;
}

