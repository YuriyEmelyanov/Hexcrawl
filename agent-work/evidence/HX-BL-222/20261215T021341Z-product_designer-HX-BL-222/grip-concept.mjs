export function mountGrip() {
  const personal = document.querySelector('[data-inventory-holder]:not([data-inventory-holder="shared"])');
  const source = [...personal.querySelectorAll('[data-inventory-entry]')].find(row => row.textContent.includes('Ration'));
  const dest = document.querySelector('[data-inventory-holder="shared"]');
  const grip = [...source.querySelectorAll('button')].find(button => button.textContent==='Передать');
  grip.id = 'ration-grip';
  grip.setAttribute('aria-describedby','ration-transfer-demo-status');
  const status = document.createElement('p');
  status.id = 'ration-transfer-demo-status';
  status.setAttribute('role','status');
  status.textContent = 'Перенести в общие запасы · 1';
  const style = document.createElement('style');
  style.textContent = `
    #ration-grip{min-height:44px;min-width:44px;touch-action:none;font-size:14px;border:1px solid #827253;border-radius:6px;color:#f4dfb2;background:#292722}
    #ration-grip:focus-visible{outline:2px solid #f5ca77;outline-offset:3px}
    #ration-transfer-demo-status{margin:6px 0;color:#ead6a9;font-size:13px}
    [data-inventory-holder="shared"][data-drop-preview]{outline:2px dashed #d2ae6c;outline-offset:2px}
    [data-inventory-holder="shared"][data-drop-preview="here"]{outline-style:solid;background:#3e3728}`;
  document.head.append(style);
  dest.before(status);
  let holding = false, pointer = null, suppressClick = false;
  const over = e => {
    const target = document.elementFromPoint(e.clientX,e.clientY);
    return !!target && dest.contains(target);
  };
  const cancel = () => {
    holding = false;
    dest.removeAttribute('data-drop-preview');
    status.textContent = 'Перенос отменён · запасы прежние';
  };
  grip.addEventListener('pointerdown', e => {
    pointer = {x:e.clientX,y:e.clientY}; grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener('pointermove', e => {
    if (!pointer) return;
    if (!holding && Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)<8) return;
    holding = true;
    const here = over(e);
    dest.dataset.dropPreview = here ? 'here' : 'available';
    status.textContent = here ? 'Отпустите, чтобы передать 1 рацион' : 'Куда перенести 1 рацион';
  });
  grip.addEventListener('pointerup', e => {
    pointer = null;
    if (!holding) return;
    suppressClick = true;
    setTimeout(() => {suppressClick=false;},0);
    if (!over(e)) {cancel();return;}
    holding = false;
    dest.removeAttribute('data-drop-preview');
    status.textContent = '1 рацион передан · макет';
  });
  grip.addEventListener('pointercancel',() => {pointer=null; if(holding)cancel();});
  grip.addEventListener('click',e => {
    if(!suppressClick)return;
    e.preventDefault();e.stopImmediatePropagation();
  },true);
}
