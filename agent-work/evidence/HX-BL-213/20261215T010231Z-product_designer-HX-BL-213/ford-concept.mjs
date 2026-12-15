export function mountFordConcept() {
  const box = document.createElement('section');
  box.id = 'ford-concept';
  box.setAttribute('aria-label', 'Макет захвата переправы');
  box.innerHTML = `
    <style>
      #ford-concept{position:fixed;z-index:500;right:16px;bottom:15px;width:min(342px,calc(100vw - 32px));font:14px/1.35 system-ui;color:#eee6d4;box-sizing:border-box}
      #ford-concept [hidden]{display:none}
      #ford-concept button{font:inherit;min-height:44px;border:1px solid #67604e;border-radius:6px;padding:7px 12px;color:#f5eee0;background:#292722;cursor:pointer}
      #ford-concept button:focus-visible{outline:2px solid #f5ca77;outline-offset:3px}
      #ford-concept .panel{border:1px solid #665b43;border-radius:10px;padding:12px;background:#1f201f;box-shadow:0 6px 26px #000b}
      #ford-concept h2{font-size:17px;margin:0 0 7px;color:#f7ecd5}
      #ford-concept p{margin:0 0 8px}
      #ford-concept dl{display:grid;grid-template-columns:90px 1fr;gap:4px 8px;margin:0 0 10px;padding-top:7px;border-top:1px solid #4d483c}
      #ford-concept dt{color:#c7c0b1}
      #ford-concept dd{margin:0;overflow-wrap:anywhere}
      #ford-concept .actions{display:flex;justify-content:space-between;gap:7px}
      #ford-concept .commit{background:#e2c180;color:#211b13;font-weight:650;border-color:#e2c180}
      #ford-concept small{display:block;color:#c7c0b1;margin-bottom:8px}
      #ford-concept .status{margin-top:5px;color:#ebd5ac}
      @media(max-width:600px){#ford-concept{right:10px;bottom:9px;width:calc(100vw - 20px)}#ford-concept .panel{padding:10px}}
    </style>
    <button id="ford-entry" type="button" aria-expanded="false">Сторожевой брод · Стража</button>
    <div class="panel" id="ford-diff" hidden>
      <h2 tabindex="-1">Сторожевой брод</h2>
      <p>Передать переправу Артели?</p>
      <dl>
        <dt>Владелец</dt><dd>Стража → Артель</dd>
        <dt>Проезд</dt><dd>Бесплатно → 2 серебряных</dd>
        <dt>Встреча</dt><dd>Патруль → дозор Артели</dd>
        <dt>Слух</dt><dd>«У брода берут пошлину»</dd>
        <dt>Соперник</dt><dd>Готовит обход · видит мастер</dd>
      </dl>
      <small>Доступ игроков к слуху определяет мастер.</small>
      <div class="actions"><button type="button" id="ford-keep">Оставить как есть</button><button type="button" id="ford-confirm" class="commit">Принять захват</button></div>
    </div>
    <div class="status" role="status"></div>`;
  document.body.append(box);
  const entry = box.querySelector('#ford-entry');
  const panel = box.querySelector('.panel');
  const status = box.querySelector('[role=status]');
  const close = () => {
    panel.hidden = true;
    entry.hidden = false;
    entry.setAttribute('aria-expanded', 'false');
    entry.focus();
  };
  entry.addEventListener('click', () => {
    status.textContent = '';
    entry.setAttribute('aria-expanded', 'true');
    entry.hidden = true;
    panel.hidden = false;
    panel.querySelector('h2').focus();
  });
  box.querySelector('#ford-keep').addEventListener('click', () => {
    status.textContent = 'Условия переправы сохранены';
    close();
  });
  box.querySelector('#ford-confirm').addEventListener('click', () => {
    entry.textContent = 'Сторожевой брод · Артель';
    entry.disabled = true;
    status.textContent = 'Пять изменений приняты';
    close();
  });
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) close();
  });
}
