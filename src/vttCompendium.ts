import type {ReferenceReadingCard} from '../scripts/vtt-static/reference-library.mjs';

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

  const update = (shared: ReferenceReadingCard[] = []) => {
    cards = shared;
    const next = JSON.stringify([language,shared]);
    if (revision === next) return;
    revision = next;
    const expanded = new Set([...host.querySelectorAll<HTMLDetailsElement>('details[open]')]
      .map(details => details.dataset.referenceReadingId));
    const active = document.activeElement?.closest<HTMLDetailsElement>('details[data-reference-reading-id]');
    const records = [...baseCompendium[language], ...shared].map(({id, title, text, sections}: ReferenceReadingCard) => {
      const details = document.createElement('details');
      details.dataset.referenceReadingId = id;
      details.className = 'vtt-reference-panel';
      details.open = expanded.has(id);
      const summary = document.createElement('summary');
      summary.textContent = title;
      details.append(summary);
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
    host.replaceChildren(...records);
    if (active && !host.closest('[hidden]')) {
      (records.find(details => details.dataset.referenceReadingId === active.dataset.referenceReadingId) ?? records[0])
        ?.querySelector('summary')?.focus();
    }
  };
  return Object.assign(update,{setLanguage(next: keyof typeof baseCompendium){
    if(language!==next){language=next;update(cards);}
  }});
}
