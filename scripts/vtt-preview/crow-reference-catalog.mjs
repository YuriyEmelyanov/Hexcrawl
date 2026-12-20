import {crowKnownItemKeys,crowItemView} from './crow-item-catalogue.mjs';
import {starterGear,localCrowStock} from './crow-packing.mjs';
import {backgrounds, crowExpertises, crowNpcBenefits} from './crow-pt3.mjs';
import {generatedProfileMask, localCrowProfile,crowStarterRuleId} from './crow-profile-locale.mjs';

export const crowPT3TableIds = Object.freeze({
  backgrounds: 'crow-pt3-backgrounds', expertises: 'crow-pt3-expertises',
  benefits: 'crow-pt3-npc-benefits', starterTraits: 'crow-pt3-starter-traits', starterItems:'crow-pt3-starter-items'
});
const source = (book, firstPage, lastPage = firstPage) => Object.freeze({edition:'PT3', book, firstPage, lastPage});
const starterSource = source('characters',1,6);
export const crowPT3TableSources = Object.freeze({
  [crowPT3TableIds.backgrounds]:starterSource, [crowPT3TableIds.expertises]:source('rules',9),
  [crowPT3TableIds.benefits]:source('characters',49), [crowPT3TableIds.starterTraits]:starterSource, [crowPT3TableIds.starterItems]:source('inventory',1,11)
});

// Accessors never expose the writable source arrays to consumers.
function readonly(value) {
  if (!value || typeof value !== 'object') return value;
  for (const child of Object.values(value)) readonly(child);
  return Object.freeze(value);
}
const starterDefinitions = backgrounds.map(definition => readonly(structuredClone(definition)));
const face = value => Number.isInteger(value) && value >= 1 && value <= 6;
const indexToDice = index => [1 + Math.floor(index / 6), 1 + index % 6];
function starterLabel(definition, first, second, lang, field) {
  const value = field === 'background' ? definition.name : definition.trait;
  return localCrowProfile({version:1,edition:'PT3',rolls:[first,second],generatedText:generatedProfileMask,[field]:value},
    field,lang === 'ru') ?? value;
}

export function crowPT3BackgroundForDice(first, second, lang = 'en') {
  if (!face(first) || !face(second)) return undefined;
  const definition = starterDefinitions[6 * (first - 1) + second - 1];
  if (!definition) return undefined;
  return {id:crowStarterRuleId('background',first,second), first, second, text:starterLabel(definition,first,second,lang,'background'), definition};
}

const titles = {
  en: ['Crows PT3 Backgrounds', 'Crows PT3 Expertises', 'Crows PT3 NPC Benefits', 'Crows PT3 Starter Traits'],
  ru: ['Crows PT3: Предыстории', 'Crows PT3: Специализации', 'Crows PT3: Бонусы связей', 'Crows PT3: Стартовые черты']
};

// Built-in label projection only: no room action, campaign storage, or title-derived rules.
export function crowPT3ReferenceLibrary(lang = 'en') {
  lang = lang === 'ru' ? 'ru' : 'en';
  const [backgroundTitle, expertiseTitle, benefitTitle, traitTitle] = titles[lang];
  const base = {version:1, gameId:'crows', public:false, lookupAudience:'players'};
  const lookup = (id,title,kindId,rows) => ({...base,id,title,kindId,method:'lookup',usage:'lookup',rows});
  const backgroundRows = backgrounds.map((_,index) => {
    const [first,second] = indexToDice(index);
    const {id, text} = crowPT3BackgroundForDice(first,second,lang);
    return {id, text, first, second};
  });
  const expertiseRows = crowExpertises.map(entry => ({id:entry.id,text:entry.label[lang]}));
  const benefitRows = crowNpcBenefits.map(entry => ({id:entry.id,text:entry.label[lang]}));
  // These are verified starter trait names, not a complete rules list.
  const traitRows = backgrounds.map((definition,index) => {
    const [first,second] = indexToDice(index);
    return {id:crowStarterRuleId('starter-trait',first,second),text:starterLabel(definition,first,second,lang,'trait')};
  });
  const itemRows = [...new Map(crowKnownItemKeys.filter(key=>!['Dog','Goat','gc'].includes(key)).map(key=>{
    const ru=lang==='ru', gear={...starterGear(key),catalogue:key};
    const row={name:key,gear}, display=crowItemView(row,ru);
    const space=ru?'Мест: ':'Slots: ',stack=ru?'Стопка: ':'Stack: ';
    return [display.id,{id:display.id,text:[localCrowStock(row,ru),display.type,display.short,space+gear.width,stack+gear.stack].filter(Boolean).join(' · ')}];
  })).values()];
  return {version:1,cards:[],results:[],tables:[
    {...base,id:crowPT3TableIds.backgrounds,title:backgroundTitle,kindId:'backgrounds',
      method:'pair',usage:'dual',sides:[6,6],rows:backgroundRows},
    lookup(crowPT3TableIds.expertises,expertiseTitle,'specializations',expertiseRows),
    lookup(crowPT3TableIds.benefits,benefitTitle,'relationships',benefitRows),
    lookup(crowPT3TableIds.starterTraits,traitTitle,'traits',traitRows),
    lookup(crowPT3TableIds.starterItems,lang==='ru'?'Crows PT3: Стартовые вещи':'Crows PT3: Starter items','items',itemRows)
  ]};
}

// Browser-native view of a built-in table; no campaign table or matching title is accepted.
export function crowPT3LookupRows(tableId, lang = 'en') {
  const table = crowPT3ReferenceLibrary(lang).tables.find(table => table.id === tableId);
  return table?.rows.map(({id,text}) => ({id,text})) ?? [];
}
