export function highlightKnownThreat() {
  const effects = document.querySelector('[data-vtt-active-effects]');
  const row = [...effects.querySelectorAll('.vtt-effect-row')].find(e=>e.firstElementChild.textContent==='Миазма');
  if (!row) throw new Error('Missing fixture threat row');
  const label = document.createElement('span');
  label.className = 'effect-threat-sign';
  label.textContent = '⚠ Опасность';
  row.firstElementChild.append(label);
  const css = document.createElement('style');
  css.textContent = `
    .effect-threat-sign{display:block;width:max-content;max-width:100%;margin-top:3px;color:#ffd69a;font-weight:650;font-size:12px;line-height:1.35}
    .vtt-effect-row>span{min-width:0;overflow-wrap:anywhere}
  `;
  document.head.append(css);
}
