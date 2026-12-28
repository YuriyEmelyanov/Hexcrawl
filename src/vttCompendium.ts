import type {ReferenceReadingCard} from '../scripts/vtt-static/reference-library.mjs';
import {crowItemNames,crowPT3BaseItems,crowPT3InventoryItems} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
import {createCompendiumItemDetail} from '../scripts/vtt-preview/compendium-item.mjs';
export {compendiumItem, createCompendiumItemDetail} from '../scripts/vtt-preview/compendium-item.mjs';
import './vtt-reference-library.css';
import type {WorkspaceNavigation} from './workspaceNavigation';

export const baseCompendium = {
  ru: [{id:'base:party-movement', title:'Перемещение отряда',
    text:'Игрок предлагает направление на карте. Мастер подтверждает ход, и маркер отряда перемещается для всех участников.'}],
  en: [{id:'base:party-movement', title:'Party movement',
    text:'A player proposes a direction on the map. The GM confirms the move, and the party marker updates for everyone.'}],
};

export function mountCompendium(host: HTMLElement, language: keyof typeof baseCompendium) {
  host.classList.add('vtt-reference-library');
  let revision = '';
  let cards: ReferenceReadingCard[] = [];

  let mode: ItemMode | undefined;
  let catalogue: {key:string; node:HTMLDetailsElement} | undefined;
  let navigation: WorkspaceNavigation | undefined;
  let restoring = false;
  const update = (shared: ReferenceReadingCard[] = [], roomMode?: string) => {
    cards = shared;
    mode = roomMode === 'classic' || roomMode === 'crows' ? roomMode : undefined;
    const next = JSON.stringify([language,mode,shared]);
    if (revision === next) return;
    revision = next;
    const expanded = new Set(restoring
      ? navigation?.reference()?.reading ?? []
      : [...host.querySelectorAll<HTMLDetailsElement>('details[open]')].map(details => details.dataset.referenceReadingId));
    restoring = false;
    const active = document.activeElement?.closest<HTMLDetailsElement>('details[data-reference-reading-id]');
    const records = [...baseCompendium[language], ...shared].map(({id, title, text, sections}: ReferenceReadingCard) => {
      const details = document.createElement('details');
      details.dataset.referenceReadingId = id;
      details.className = 'vtt-reference-panel';
      details.open = expanded.has(id);
      const summary = document.createElement('summary');
      summary.textContent = title;
      details.append(summary);
      details.addEventListener('toggle',event => {
        if (!event.isTrusted || !details.isConnected || !navigation) return;
        const reading = [...host.querySelectorAll<HTMLDetailsElement>('[data-reference-reading-id][open]')]
          .map(element => element.dataset.referenceReadingId).filter((value): value is string => !!value);
        navigation.setReference({...navigation.reference(),reading});
      });
      if (text !== undefined) {
        const paragraph = document.createElement('p');
        paragraph.className = 'vtt-reference-text';
        paragraph.textContent = text;
        details.append(paragraph);
      }
      for (const section of sections ?? []) {
        const heading = document.createElement('h3');
        heading.textContent = section.title;
        const paragraph = document.createElement('p');
        paragraph.className = 'vtt-reference-text';
        paragraph.textContent = section.text;
        details.append(heading, paragraph);
      }
      return details;
    });
    if (mode) {
      const key = mode + ':' + language;
      if (catalogue?.key !== key) {
        const scope = navigation;
        const reading = scope?.reference();
        catalogue = {key,node:createCompendiumItems(mode,language,undefined,{
          query:reading?.itemQuery,open:reading?.itemOpen,
          change:(query, open) => {
            if (scope && scope === navigation) scope.setReference({...scope.reference(),itemQuery:query.trim() || undefined,itemOpen:open});
          }
        })};
      }
      host.prepend(catalogue.node);
    } else {
      catalogue?.node.remove();
      catalogue = undefined;
    }
    for (const previous of [...host.children]) if (previous !== catalogue?.node) previous.remove();
    host.append(...records);
    if (active && !host.closest('[hidden]')) {
      (records.find(details => details.dataset.referenceReadingId === active.dataset.referenceReadingId) ?? records[0])
        ?.querySelector('summary')?.focus();
    }
  };
  return Object.assign(update,{setNavigation(next: WorkspaceNavigation | undefined){
    if (navigation === next) return;
    navigation = next;
    restoring = true;
    revision = '';
    catalogue?.node.remove();
    catalogue = undefined;
    update(cards,mode);
  },setLanguage(next: keyof typeof baseCompendium){
    if(language!==next){language=next;update(cards,mode);}
  }});
}

type ItemMode = 'classic' | 'crows';
type Locale = keyof typeof baseCompendium;

export function createCompendiumItems(mode: ItemMode, language: Locale, options?: {onPick: (id:string) => void},
  navigation?: {query?: string; open?: boolean; change: (query:string, open:boolean) => void}) {
  const ru = language === 'ru';
  const root = document.createElement('details');
  root.className = 'vtt-reference-panel vtt-compendium-items';
  root.dataset.compendiumItems = mode;
  root.open = navigation?.open === true;
  const summary = document.createElement('summary');
  summary.textContent = ru ? 'Предметы' : 'Items';
  const label = document.createElement('label');
  label.textContent = ru ? 'Поиск предметов' : 'Find items';
  const search = document.createElement('input');
  search.type = 'search';
  search.maxLength = 100;
  search.value = (navigation?.query ?? '').slice(0, search.maxLength);
  label.append(search);
  const results = document.createElement('ul');
  results.className = 'vtt-compendium-item-results';
  const detail = document.createElement('div');
  detail.setAttribute('aria-live','polite');
  const catalogue = [...(mode==='crows'?crowPT3InventoryItems:crowPT3BaseItems)].sort((a,b) => a[language].localeCompare(b[language],language));
  function draw() {
    const key = search.value.trim().toLocaleLowerCase(language);
    const matches = catalogue.filter(item => crowItemNames(item).some(name => name.toLocaleLowerCase(language).includes(key)));
    const empty = document.createElement('li');
    empty.textContent = ru ? 'Ничего не найдено' : 'No items found';
    detail.replaceChildren();
    results.replaceChildren(...(matches.length ? matches.map(item => {
      const row = document.createElement('li');
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'secondary';
      open.textContent = item[language];
      open.addEventListener('click', () => {
        const card = createCompendiumItemDetail(item.id,mode,language);
        if (!card) return;
        if (options) {
          const add = document.createElement('button');
          add.type = 'button';
          add.textContent = ru ? 'Добавить' : 'Add';
          add.addEventListener('click', () => options.onPick(item.id));
          card.append(add);
        }
        detail.replaceChildren(card);
        const title = card.querySelector('h3');
        if (title) {title.tabIndex = -1; title.focus();}
      });
      row.append(open);
      return row;
    }) : [empty]));
  }
  root.addEventListener('toggle', () => {
    if (!root.isConnected) return;
    if (root.open && !results.childElementCount) draw();
    navigation?.change(search.value,root.open);
  });
  search.addEventListener('input',() => {
    draw();
    navigation?.change(search.value,root.open);
  });
  root.append(summary,label,detail,results);
  if (root.open) draw();
  return root;
}
