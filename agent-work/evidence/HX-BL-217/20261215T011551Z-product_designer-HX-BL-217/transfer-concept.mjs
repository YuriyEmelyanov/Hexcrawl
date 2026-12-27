export function mountTransferConcept() {
  const box=document.createElement('section');
  box.id='transfer-concept';
  box.setAttribute('aria-label','Перенос выбранной области');
  box.innerHTML=`
    <style>
      #transfer-concept{position:fixed;z-index:500;bottom:15px;right:16px;width:min(357px,calc(100vw - 32px));font:14px/1.35 system-ui;color:#eee6d4}
      #transfer-concept [hidden]{display:none}
      #transfer-concept .panel{border:1px solid #665b43;border-radius:9px;padding:12px;background:#1f201f;box-shadow:0 6px 26px #000b}
      #transfer-concept h2{font-size:17px;margin:0 0 7px}
      #transfer-concept p{margin:0 0 8px}
      #transfer-concept ul{margin:0 0 10px;padding-left:17px}
      #transfer-concept li{margin:4px 0}
      #transfer-concept button{font:inherit;min-height:44px;box-sizing:border-box;color:#f5eee0;cursor:pointer;border:1px solid #67604e;border-radius:6px;padding:7px 12px;background:#292722}
      #transfer-concept button:focus-visible{outline:2px solid #f5ca77;outline-offset:3px}
      #transfer-concept .choices{display:flex;justify-content:space-between;gap:7px}
      #transfer-concept .place{background:#e2c180;color:#211b13;border-color:#e2c180;font-weight:650}
      #transfer-concept button:disabled{background:#47443f;color:#c2b9a8;border-color:#47443f;cursor:default}
      #transfer-concept [role=status]{color:#e5c688}
      #transfer-footprint{pointer-events:none;position:fixed;z-index:490;display:flex;gap:0;transform:translate(-50%,-50%);align-items:center}
      #transfer-footprint i{height:56px;width:50px;background:#edce6794;border:1px dashed #ffe9a4;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
      #transfer-footprint i:nth-child(2){transform:translateY(-13px)}
      #transfer-footprint[data-blocked] i{background:repeating-linear-gradient(45deg,#c868506e 0 8px,#53201f75 8px 16px)}
      @media(max-width:600px){#transfer-concept{right:10px;bottom:9px;width:calc(100vw - 20px)}#transfer-concept .panel{padding:10px}}
    </style>
    <div class="panel" id="transfer-panel">
      <h2 tabindex="-1">Перенос области</h2>
      <p>Лисья долина · 3 гекса, 1 переправа</p>
      <ul><li>Таблица встреч будет скопирована</li><li>Ссылку на пост исключили</li><li>Права доступа останутся в исходной кампании</li></ul>
      <p role="status">Два гекса заняты. Выбери другое место.</p>
      <div class="choices"><button id="transfer-abort">Отмена</button><button id="transfer-reanchor">Другой гекс</button><button id="transfer-confirm" class="place" disabled>Перенести</button></div>
    </div>`;
  const shape=document.createElement('div');
  shape.id='transfer-footprint';
  shape.setAttribute('aria-hidden','true');
  shape.innerHTML='<i></i><i></i><i></i>';
  const position=(clear)=>{shape.style.left=(innerWidth<=600?(clear?40:71):(clear?60:75))+'%';shape.style.top=(clear?46:37)+'%';shape.toggleAttribute('data-blocked',!clear);};
  position(false);
  document.body.append(box,shape);
  const close=()=>{box.remove();shape.remove();};
  box.querySelector('#transfer-abort').addEventListener('click',close);
  box.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  const status=box.querySelector('[role=status]');
  const confirm=box.querySelector('#transfer-confirm');
  box.querySelector('#transfer-reanchor').addEventListener('click',()=>{
    position(true);status.textContent='Место свободно. Связи готовы к переносу.';confirm.disabled=false;
  });
  confirm.addEventListener('click',()=>{
    shape.remove();confirm.disabled=true;status.textContent='Область перенесена в макете';
  });
}
