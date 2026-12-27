export function mountExterior({title,exterior}) {
  const library = document.querySelector('[data-vtt-reference-library]');
  const origin = [...library.querySelectorAll('button')].find(e=>e.textContent===title);
  const card = document.createElement('section');
  card.className = 'vtt-reference-panel';
  card.id = 'exterior-proposal';
  card.hidden = true;
  card.setAttribute('aria-label','Внешний вид');
  card.innerHTML = `
    <style>
      #exterior-proposal{font:14px/1.35 system-ui;color:#eee6d4;padding:12px;background:#1f201f;border:1px solid #665b43;border-radius:8px}
      #exterior-proposal[hidden]{display:none}
      #exterior-proposal h3{margin:0 0 7px;font-size:17px}
      #exterior-proposal .actions{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px}
      #exterior-proposal button{border:1px solid #67604e;border-radius:6px;min-height:44px;padding:7px 12px;color:#f5eee0;background:#292722;cursor:pointer}
      #exterior-proposal button:focus-visible{outline:2px solid #f5ca77;outline-offset:3px}
      #exterior-proposal [data-reading]{margin:0 0 12px;color:#f4e3c4;overflow-wrap:anywhere}
    </style>
    <h3 tabindex="-1"></h3>
    <p data-reading></p>
    <div class="actions"><button type="button" data-return>К списку</button><button type="button" data-gm-notes>Заметки мастера</button></div>`;
  card.querySelector('h3').textContent=title;
  card.querySelector('[data-reading]').textContent=exterior || 'Внешний вид пока не описан';
  const siblings=[...library.children].map(node=>[node,node.hidden]);
  library.append(card);
  const restore=()=>{for(const [node,hidden] of siblings)node.hidden=hidden;};
  let authorEntry = false;
  const close=()=>{card.hidden=true;restore();origin.focus();};
  origin.addEventListener('click',event=>{
    if(authorEntry)return;
    event.preventDefault();event.stopImmediatePropagation();
    for(const [node] of siblings)node.hidden=true;
    card.hidden=false;
    const heading=card.querySelector('h3');
    heading.focus();
    heading.scrollIntoView({block:'nearest'});
  },true);
  card.querySelector('[data-return]').addEventListener('click',close);
  card.addEventListener('keydown',event=>{if(event.key==='Escape')close();});
  card.querySelector('[data-gm-notes]').addEventListener('click',()=>{
    card.hidden=true;restore();
    authorEntry=true;
    origin.click();
    authorEntry=false;
  });
}
