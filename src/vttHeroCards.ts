import {readCrow, type Crow} from './crowsHero.ts';
export type HeroCardFields = {name: string; description: string};
export type HeroCard = HeroCardFields & {id: string; revision: number; crow?:Crow};
export type HeroCardAction = {kind: 'create-hero' | 'edit-hero' | 'import-heroes';
  id: string; card?: HeroCardFields & {crow?:Crow}; generateCrow?:boolean; ru?:boolean; cardRevision?: number; bundle?: HeroCardBundle};
type HeroCardBundle = {schema: 'hexcrawl-hero-cards'; version: 1; cards: HeroCardFields[]};

export const heroCardNameLength = 80;
export const heroCardDescriptionLength = 4000;
// Leave room for the action envelope under the shared 64 KiB VTT request limit.
export const heroCardFileBytes = 48 * 1024;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const heroId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?::\d+)?$/i;
const asRecord = (value: unknown) => value && typeof value === 'object' ? value as Record<string, unknown> : null;
const withinBudget = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength <= heroCardFileBytes;

export function readHeroCardFields(value: unknown): HeroCardFields | null {
  const fields = asRecord(value);
  if (!fields || typeof fields.name !== 'string' || typeof fields.description !== 'string') return null;
  const name = fields.name.trim();
  if (!name || name.length > heroCardNameLength || fields.description.length > heroCardDescriptionLength) return null;
  return {name, description: fields.description};
}

export function heroCardBundle(cards: HeroCardFields[]): HeroCardBundle {
  return {schema: 'hexcrawl-hero-cards', version: 1, cards: cards.map(({name, description}) => ({name, description}))};
}

export function readHeroCardBundle(value: unknown): HeroCardBundle | null {
  const bundle = asRecord(value);
  if (!bundle || bundle.schema !== 'hexcrawl-hero-cards' || bundle.version !== 1 ||
      !Array.isArray(bundle.cards) || !bundle.cards.length || !withinBudget(bundle)) return null;
  const cards = bundle.cards.map(readHeroCardFields);
  if (!cards.every(card => card !== null)) return null;
  return heroCardBundle(cards);
}

export function readStoredHeroCards(value: unknown): HeroCard[] | null {
  if (!Array.isArray(value) || !withinBudget(value)) return null;
  const cards: HeroCard[] = [];
  const ids = new Set<string>();
  for (const item of value) {
    const fields = readHeroCardFields(item);
    if (!fields || typeof item.id !== 'string' || !heroId.test(item.id) || ids.has(item.id) ||
        !Number.isSafeInteger(item.revision) || item.revision < 0) return null;
    ids.add(item.id);
    const crow = item.crow === undefined ? undefined : readCrow(item.crow);
    if (crow === null) return null;
    cards.push({...fields, ...(crow && {crow}), id:item.id, revision:item.revision});
  }
  return cards;
}

export function applyHeroCardAction(cards: HeroCard[], action: HeroCardAction): HeroCard[] | null {
  if (typeof action.id !== 'string') return null;
  const exactFields = (a: HeroCardFields, b: HeroCardFields) => a.name === b.name && a.description === b.description;
  if (action.kind === 'edit-hero') {
    const fields = readHeroCardFields(action.card);
    const previous = cards.find(card => card.id === action.id);
    if (!fields || !previous || !Number.isSafeInteger(action.cardRevision)) return null;
    const crow = action.card?.crow === undefined ? previous.crow : readCrow(action.card.crow);
    if (crow === null || JSON.stringify(crow?.rolls) !== JSON.stringify(previous.crow?.rolls)) return null;
    if (action.cardRevision === previous.revision - 1 && exactFields(previous, fields) && JSON.stringify(crow) === JSON.stringify(previous.crow)) return cards;
    if (action.cardRevision !== previous.revision) return null;
    const updated = cards.map(card => card === previous ? {...card, ...fields, ...(crow && {crow}), revision:card.revision + 1} : card);
    return withinBudget(updated) ? updated : null;
  }

  if (!uuid.test(action.id)) return null;
  let next: HeroCard[];
  if (action.kind === 'create-hero') {
    const fields = readHeroCardFields(action.card);
    const crow = action.card?.crow === undefined ? undefined : readCrow(action.card.crow);
    if (!fields || crow === null) return null;
    next = [{...fields, ...(crow && {crow}), id:action.id, revision:0}];
  } else {
    const bundle = readHeroCardBundle(action.bundle);
    if (!bundle) return null;
    next = bundle.cards.map((fields, index) => ({...fields, id:action.id + ':' + index, revision:0}));
  }

  const known = cards.filter(card => card.id === action.id || card.id.startsWith(action.id + ':'));
  if (known.length) return known.length === next.length && next.every((card, index) =>
    known[index].id === card.id && exactFields(known[index], card) &&
    JSON.stringify(known[index].crow) === JSON.stringify(card.crow)) ? cards : null;
  const combined = [...cards, ...next];
  return withinBudget(combined) ? combined : null;
}
