export function mountMillConcept() {
  const box=document.createElement('section');
  box.id='mill-concept';
  box.setAttribute('aria-label','Макет состояния места');
  box.innerHTML=`
    <style>
      #mill-concept{position:fixed;z-index:500;bottom:15px;right:16px;width:min(330px,calc(100vw - 32px));font:14px/1.35 system-ui;color:#eee6d4}
      #mill-concept [hidden]{display:none}
      #mill-concept .panel{border:1px solid #665b43;border-radius:9px;padding:12px;background:#1f201f;box-shadow:0 6px 26px #000b}
      #mill-concept h2{font-size:17px;margin:0 0 7px}
      #mill-concept p{margin:0 0 6px}
      #mill-concept ul{margin:0;padding:0;list-style:none}
      #mill-concept li{margin:4px 0}
      #mill-concept li b{font-weight:550;color:#f3d9a8}
      #mill-concept details{margin-top:8px;border-top:1px solid #49443a}
      #mill-concept button,#mill-concept summary{font:inherit;min-height:44px;box-sizing:border-box;color:#f5eee0;cursor:pointer}
      #mill-concept summary{padding:10px 0 7px}
      #mill-concept button{border:1px solid #67604e;border-radius:6px;padding:7px 12px;background:#292722}
      #mill-concept b{margin-right:5px}
      #mill-concept button:focus-visible,#mill-concept summary:focus-visible{outline:2px solid #f5ca77;outline-offset:3px}
      @media(max-width:600px){#mill-concept{right:10px;bottom:9px;width:calc(100vw - 20px)}#mill-concept .panel{padding:10px}}
    </style>
    <button id="mill-entry" aria-expanded="false">Старая мельница</button>
    <div class="panel" id="mill-state" hidden>
      <h2 tabindex="-1">Старая мельница</h2>
      <ul><li><b>Вход</b> угроза устранена</li><li><b>Дверь</b> открыта</li><li><b>Находка</b> жетон у отряда</li></ul>
      <details><summary>Смотритель и соседний пост</summary>
        <p>Смотритель узнаёт отряд.</p><p>На посту знают, что вход открыт.</p>
      </details>
      <button id="mill-close">К карте</button>
    </div>`;
  document.body.append(box);
  const entry=box.querySelector('#mill-entry');
  const panel=box.querySelector('.panel');
  entry.addEventListener('click',()=>{
    entry.hidden=true;entry.setAttribute('aria-expanded','true');panel.hidden=false;
    panel.querySelector('h2').focus();
  });
  const close=()=>{panel.hidden=true;entry.hidden=false;entry.setAttribute('aria-expanded','false');entry.focus();};
  box.querySelector('#mill-close').addEventListener('click',close);
  box.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
}
