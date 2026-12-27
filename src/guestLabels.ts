type Language = 'ru'|'en';

// These labels have no user data and can also be updated on the live page.
export function setGuestSharedLabels(doc: Document, language: Language) {
  const en = language === 'en';
  const route = doc.getElementById('movement')!;
  route.textContent = en ? 'Route' : 'Маршрут';
  route.closest('section')!.querySelector('h3')!.textContent = en ? 'Movement' : 'Перемещение';
  const names: Record<string,[string,string]> = {
    'label[for=personal-note]':['Личная заметка','Personal note'],
    'label[for=general-personal-note]':['Личные заметки и слухи','Personal notes and rumours'],
    '#general-note-status':['Не удалось сохранить заметку в браузере.','Could not save your note in this browser.'],
    '#delete-note':['Удалить заметку','Delete note'],
    '#cancel':['Отменить ход','Cancel move'],
    '#personal-notes summary':['Мои заметки','My notes'],
    '#player-archive-actions summary':['Карта игрока','Player map'],
    '#export-player-archive':['Выгрузить JSON','Export JSON'],
    '#export-player-png':['Выгрузить PNG','Export PNG'],
    '#open-player-archive':['Открыть JSON игрока','Open player JSON'],
    '#player-archive-title':['Сохранённая карта игрока','Saved player map'],
    '#player-archive-dialog button':['Вернуться к игре','Return to game'],
    '#note-status':['Не удалось сохранить заметку в браузере.','Could not save your note in this browser.'],
  };
  for (const [selector,labels] of Object.entries(names)) doc.querySelector(selector)!.textContent=labels[en?1:0];
  const regions: Record<string,[string,string]> = {
    '#map':['Карта гекскроула','Hexcrawl map'],
    '.vtt-room-card .side-panel':['Управление картой','Map controls'],
    '#point-card':['Карточка точки','Point details'],
    '[data-player-archive-map]':['Сохранённая часть карты','Saved map area'],
  };
  for (const [selector,labels] of Object.entries(regions)) doc.querySelector(selector)!.setAttribute('aria-label',labels[en?1:0]);
}

// Translate character chrome only on the empty template. Once mounted, the
// folio owns its language and markup (including inline editors and drafts).
export function setGuestLabels(doc: Document, language: Language) {
  setGuestSharedLabels(doc,language);
  if (language === 'ru') return;
  const labels:Record<string,string> = {
    '#player-heroes summary':'My heroes',
    '#assigned-heroes-empty':'The GM has not assigned any heroes yet.',
    '#create-assigned-hero':'Create hero', '#save-assigned-hero':'Save hero',
    '#cancel-assigned-hero':'Cancel', '#share-assigned-hero':'Grant access',
    '#hero-access-export':'Save access JSON','#open-hero-access-file':'Open access JSON',
  };
  for (const [selector,label] of Object.entries(labels)) doc.querySelector(selector)!.textContent=label;
  for (const [id,label] of Object.entries({'assigned-hero-name':'Name','assigned-hero-description':'Description','assigned-hero-share-player':'Grant access to'})) {
    const field=doc.getElementById(id)!;
    field.closest('label')!.firstChild!.textContent=label;
  }
  doc.getElementById('assigned-heroes')!.setAttribute('aria-label','Hero cards');
}
