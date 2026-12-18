// Only the empty template is translated. Never modify names, notes or shared data.
export function setGuestLabels(doc: Document, language: 'ru'|'en') {
  doc.getElementById('movement')!.textContent = language === 'ru' ? 'Маршрут' : 'Route';
  if (language === 'ru') return;
  const labels:Record<string,string> = {
    '.vtt-panel-section h3':'Movement', '#player-heroes summary':'My heroes',
    '#assigned-heroes-empty':'The GM has not assigned any heroes yet.',
    '#create-assigned-hero':'Create hero', '#save-assigned-hero':'Save hero',
    '#cancel-assigned-hero':'Cancel', '#share-assigned-hero':'Grant access',
    '#hero-access-export':'Save access JSON','label[for=hero-access-file]':'Open access JSON',
    'label[for=personal-note]':'Personal note','#delete-note':'Delete note',
    '#personal-notes summary':'My notes', '#player-archive-actions summary':'Player map',
    '#export-player-archive':'Export JSON', 'label[for=import-player-archive]':'Open player JSON',
    '#player-archive-title':'Saved player map', '#player-archive-dialog button':'Return to game',
    '#note-status':'Could not save your note in this browser.',
  };
  for (const [selector,label] of Object.entries(labels)) doc.querySelector(selector)!.textContent=label;
  for (const [id,label] of Object.entries({'assigned-hero-name':'Name','assigned-hero-description':'Description','assigned-hero-share-player':'Grant access to'})) {
    const field=doc.getElementById(id)!;
    field.closest('label')!.firstChild!.textContent=label;
  }
  doc.getElementById('assigned-heroes')!.setAttribute('aria-label','Hero cards');
  doc.getElementById('point-card')!.setAttribute('aria-label','Point details');
  doc.querySelector('[data-player-archive-map]')!.setAttribute('aria-label','Saved map area');
}
