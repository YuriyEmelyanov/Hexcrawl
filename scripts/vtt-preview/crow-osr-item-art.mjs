import {crowOsrSpellArt} from './crow-osr-spell-art.mjs';
import {crowOsrGearArt} from './crow-osr-gear-art.mjs';
import {crowOsrCombatArt} from './crow-osr-combat-art.mjs';

// One carved face for all books. Its covers, page block and spine are
// parts of one even-odd impression; the sign is bare, transparent paper.
const cover='M9 10Q18 6 36 4L42 7 44 12 41 36Q40 40 34 41L14 45Q6 45 5 38L7 18Z M11 13L9 35 12 37 15 11Z M9 39Q11 42 17 41L36 37 38 34Q25 37 15 39Z';
const fallback='M4 13L23 4 44 13 43 37 24 45 5 36Z M8 14L24 21 40 14 24 8Z M22 24L22 40 19 39 19 23Z M8 19L16 23 16 26 8 22Z M27 26L39 21 39 24 27 29Z';
const journal='M18 18L34 16 34 20 18 22Z M18 25L33 23 33 27 18 29Z M18 32L29 30 29 34 18 36Z';
const extraSources=Object.freeze({
  'crow-pt3-item-gc':'@money',
  'crow-pt3-item-lore-book-historical-lore':'Lore book (Historical Lore)',
  'crow-pt3-item-lore-book-monster-lore':'Lore book (Monster Lore)',
  'crow-pt3-item-lore-book-nature-lore':'Lore book (Nature Lore)',
  'crow-pt3-item-musical-instrument-lute':'crow-pt3-item-musical-instrument',
});
const art={...crowOsrCombatArt,...crowOsrGearArt,...crowOsrSpellArt,
  'crow-pt3-item-dog':'M5 22l6-8 9 2 7 9 10 1 4-6 4 2-4 9-5 3-2 10h-6l1-8-8 1-4 7h-5V32l-7-3Z M10 23l4-1-2-3Z M17 18l1 7 4 2-1-6Z',
  'crow-pt3-item-goat':'M4 20l5-6 1-8 4 5 5-7 1 11 8 8 12-1 5 4-4 8-3 9h-5l1-9-11 1-3 8h-5l1-12-5-3-3 6-1-8-3-2Z M11 20l4-2-1-2-3 2Z M21 25l5 4 8-1-7-1-5-3Z',
};

export function crowOsrItemArt(view){
  const key=extraSources[view.id]??view.id;
  const motif=key&&Object.hasOwn(art,key)?art[key]:undefined;
  const book=view.kind==='book'||view.kind==='spellbook'||key==='crow-pt3-item-journal';
  return book?cover+' '+(motif??journal):motif??(view.kind==='animal'?art['@animal']:undefined)??art['@fallback']??fallback;
}
export function hasCrowOsrItemArt(id){
  const key=extraSources[id]??id;
  return Boolean(key&&Object.hasOwn(art,key));
}
