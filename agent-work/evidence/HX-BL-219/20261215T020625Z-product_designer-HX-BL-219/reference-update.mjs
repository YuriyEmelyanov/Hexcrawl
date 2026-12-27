export function mountUpdatePreview() {
  const panel = document.createElement('section');
  panel.className = 'reference-update-demo';
  panel.setAttribute('aria-label','Макет сверки справочника');
  panel.innerHTML = `
    <style>
      .reference-update-demo{position:fixed;z-index:500;right:16px;bottom:15px;width:min(410px,calc(100vw - 32px));color:#eee6d4;font:14px/1.35 system-ui}
      .reference-update-demo [hidden]{display:none}
      .reference-update-demo article{padding:14px;background:#1f201f;border:1px solid #665b43;border-radius:9px;box-shadow:0 6px 26px #000b}
      .reference-update-demo h2{font-size:17px;margin:0 0 7px}
      .reference-update-demo p{margin:0 0 8px}
      .reference-update-demo fieldset{margin:0 0 7px;padding:0;border:0}
      .reference-update-demo legend{font-weight:650;margin-bottom:3px}
      .reference-update-demo label{display:flex;align-items:center;gap:8px;min-height:44px}
      .reference-update-demo small{display:block;color:#f0d7a5;margin:6px 0 10px}
      .reference-update-demo button{font:inherit;min-height:44px;padding:7px 12px;color:#f5eee0;background:#292722;border:1px solid #67604e;border-radius:6px;cursor:pointer}
      .reference-update-demo button:focus-visible,.reference-update-demo input:focus-visible{outline:2px solid #f5ca77;outline-offset:3px}
      .reference-update-demo .row{display:flex;flex-wrap:wrap;justify-content:space-between;gap:5px}
      .reference-update-demo button[data-apply]{background:#e2c180;color:#211b13;font-weight:650;border-color:#e2c180}
      .reference-update-demo button:disabled{background:#44413b;color:#c7c0b1;border-color:#575247;cursor:default}
      .reference-update-demo .preview{margin-top:5px}
      @media(max-width:600px){.reference-update-demo{right:10px;bottom:9px;width:calc(100vw - 20px)}.reference-update-demo article{padding:10px}}
    </style>
    <button type="button" data-open>Сверить новую версию</button>
    <article hidden>
      <h2 tabindex="-1">Встречи у брода</h2>
      <p>Версия 2 · обновление одной таблицы</p>
      <fieldset><legend>Обе стороны изменили строку «Дозор»</legend>
        <label><input type="radio" name="ford-row" value="local"> Моя версия · знакомый дозор</label>
        <label><input type="radio" name="ford-row" value="incoming"> Версия автора · дозор Артели</label>
      </fieldset>
      <small>«Проводники» отсутствует. Переход из строки будет недоступен.</small>
      <div class="row"><button data-cancel>Отмена</button><button data-apply disabled>Обновить</button></div>
      <p class="preview" role="status"></p>
    </article>`;
  document.body.append(panel);
  const article = panel.querySelector('article');
  const open = panel.querySelector('[data-open]');
  const apply = panel.querySelector('[data-apply]');
  const status = panel.querySelector('[role=status]');
  const choices = [...panel.querySelectorAll('input')];
  let scenario = 'preview';
  const reset = () => {
    article.hidden = true;
    open.hidden = false;
    choices.forEach(input => {input.checked=false;input.disabled=false;});
    panel.querySelector('fieldset').hidden = false;
    status.textContent = '';
    apply.disabled = true;
    open.focus();
  };
  open.addEventListener('click', () => {
    open.hidden = true;
    article.hidden = false;
    article.querySelector('h2').focus();
    if (scenario === 'updated') {
      panel.querySelector('fieldset').hidden = true;
      status.textContent = 'Эта версия уже применена';
    }
  });
  choices.forEach(input => input.addEventListener('change', () => {apply.disabled = false;}));
  panel.querySelector('[data-cancel]').addEventListener('click',reset);
  panel.addEventListener('keydown', (event) => {if(event.key==='Escape')reset();});
  apply.addEventListener('click', () => {
    status.textContent = 'В макете обновлена одна таблица';
    scenario = 'updated';
    choices.forEach(input => {input.disabled=true;});
    apply.disabled = true;
  });
}
