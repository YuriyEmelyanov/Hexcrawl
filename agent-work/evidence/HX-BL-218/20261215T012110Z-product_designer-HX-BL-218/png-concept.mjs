export function mountPngConcept() {
  const box=document.createElement('section');
  box.id='png-concept';
  box.setAttribute('aria-label','Макет параметров PNG');
  box.innerHTML=`
    <style>
      #png-concept{position:fixed;z-index:500;bottom:15px;right:16px;width:min(325px,calc(100vw - 32px));font:14px/1.35 system-ui;color:#eee6d4}
      #png-concept [hidden],#png-preview-frame[hidden]{display:none}
      #png-concept .panel{border:1px solid #665b43;border-radius:9px;padding:12px;background:#1f201f;box-shadow:0 6px 26px #000b}
      #png-concept h2{font-size:17px;margin:0 0 7px}
      #png-concept p{margin:0 0 8px}
      #png-concept button,#png-concept summary,#png-concept label{font:inherit;min-height:44px;box-sizing:border-box;color:#f5eee0;cursor:pointer}
      #png-concept button{border:1px solid #67604e;border-radius:6px;padding:7px 12px;background:#292722}
      #png-concept summary{padding:10px 0}
      #png-concept label{display:flex;align-items:center;gap:8px}
      #png-concept .actions{display:flex;justify-content:space-between;gap:8px}
      #png-concept .primary{background:#e2c180;color:#211b13;font-weight:650;border-color:#e2c180}
      #png-preview-frame{pointer-events:none;position:fixed;z-index:490;top:23%;left:58%;width:30%;height:28%;border:2px dashed #efc477;border-radius:4px}
      @media(max-width:600px){#png-concept{right:10px;bottom:9px;width:calc(100vw - 20px)}#png-concept .panel{padding:10px}#png-preview-frame{left:16%;width:68%;top:19%;height:28%}}
    </style>
    <button id="png-options" aria-expanded="false">Параметры PNG</button>
    <div class="panel" id="png-panel" hidden>
      <h2 tabindex="-1">PNG карты игрока</h2>
      <p>В рамку попадают только доступные тебе гексы.</p>
      <details>
        <summary>Легенда</summary>
        <label><input type="checkbox" checked /> Места</label>
        <label><input type="checkbox" checked /> Рельеф</label>
        <label><input type="checkbox" checked /> Дороги и реки</label>
      </details>
      <details><summary>Сетка для VTT</summary><p>Ориентация гекса, шаг и смещение будут указаны рядом с PNG.</p></details>
      <div class="actions"><button id="png-cancel">Отмена</button><button id="png-apply" class="primary">Выгрузить фрагмент</button></div>
      <div role="status"></div>
    </div>`;
  const frame=document.createElement('div');
  frame.id='png-preview-frame';frame.hidden=true;frame.setAttribute('aria-hidden','true');
  document.body.append(box,frame);
  const entry=box.querySelector('#png-options');
  const panel=box.querySelector('.panel');
  const close=()=>{panel.hidden=true;frame.hidden=true;entry.hidden=false;entry.setAttribute('aria-expanded','false');entry.focus();};
  entry.addEventListener('click',()=>{entry.hidden=true;entry.setAttribute('aria-expanded','true');panel.hidden=false;frame.hidden=false;panel.querySelector('h2').focus();});
  box.querySelector('#png-cancel').addEventListener('click',close);
  box.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  box.querySelector('#png-apply').addEventListener('click',()=>{box.querySelector('[role=status]').textContent='Готово в макете';});
}
