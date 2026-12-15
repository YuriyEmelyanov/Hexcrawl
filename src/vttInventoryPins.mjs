import {placeMapWidget,visibleWidgetArea} from './vttWidgetPosition.mjs';

// Persist the link and local placement, never the projected item value.
export function mountInventoryPins(host, settings, room, language, openSource) {
  const ru = language === 'ru';
  const map = host.parentElement.querySelector('#map');
  const group = document.createElement('fieldset');
  group.hidden = true;
  group.className = 'vtt-widget-settings-row';
  const title = document.createElement('legend');
  title.textContent = ru ? 'Припасы на карте' : 'Supplies on the map';
  const options = document.createElement('div');
  group.append(title,options);
  settings.append(group);
  const visible = document.createElement('div');
  visible.className = 'vtt-inventory-pins';
  visible.hidden = true;
  host.append(visible);
  let storageKey, pins = [], rows = [], heroes = [];
  let last = '', items = [], frame = 0;
  const screen = () => matchMedia('(max-width:900px)').matches ? 'narrow' : 'wide';
  const currentViewport = () => {
    const view = window.visualViewport;
    if (!view) return {left:0,top:0,right:innerWidth,bottom:innerHeight};
    return {left:view.offsetLeft,top:view.offsetTop,
      right:view.offsetLeft+view.width,bottom:view.offsetTop+view.height};
  };
  const controls = () => [...host.children,...host.querySelectorAll('.vtt-effect-popover, .vtt-calendar-editor'),
    ...document.querySelectorAll('.vtt-panel-header')]
    .filter(element=>element!==visible && !element.hidden)
    .map(element=>element.getBoundingClientRect()).filter(rect=>rect.width && rect.height);

  function layout() {
    frame = 0;
    if (!map || !items.length) return;
    const bounds = map.getBoundingClientRect();
    const area = visibleWidgetArea(bounds,currentViewport());
    const positionOf = item => item.drag ?? item.pin.positions?.[screen()] ?? item.pin.positions?.wide;
    const obstacles = [...controls(),...items.filter(item=>!positionOf(item)).map(item=>item.element.getBoundingClientRect())];
    for (const item of items.filter(positionOf)) {
      const position = positionOf(item);
      item.element.classList.add('vtt-inventory-pin-placed');
      const {width,height} = item.element.getBoundingClientRect();
      const chosen = placeMapWidget(area,{width,height},{x:bounds.left+position.x,y:bounds.top+position.y},obstacles);
      item.element.style.visibility = chosen ? '' : 'hidden';
      if (!chosen) continue;
      item.element.style.left = chosen.x+'px';
      item.element.style.top = chosen.y+'px';
      obstacles.push({left:chosen.x,top:chosen.y,right:chosen.x+width,bottom:chosen.y+height});
    }
  }

  function scheduleLayout() {
    if (!frame) frame = requestAnimationFrame(layout);
  }
  if (map) {
    const observer = new ResizeObserver(scheduleLayout);
    observer.observe(map);
    observer.observe(host);
  }
  window.addEventListener('resize',scheduleLayout);
  window.addEventListener('scroll',scheduleLayout);
  window.visualViewport?.addEventListener('resize',scheduleLayout);
  window.visualViewport?.addEventListener('scroll',scheduleLayout);

  function write() {
    try { if (storageKey) localStorage.setItem(storageKey,JSON.stringify(pins)); } catch { /* Still available this visit. */ }
  }
  function addHandle(item, name) {
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'vtt-inventory-pin-grip';
    handle.dataset.pinFocus = `move:${item.pin.hero}:${item.pin.entry}`;
    handle.textContent = '⠿';
    handle.setAttribute('aria-label',(ru?'Переместить виджет: ':'Move widget: ')+name);
    let pointer;
    const commit = position => {
      item.pin.positions = {...item.pin.positions,[screen()]:position};
      item.drag = undefined;
      write();
      scheduleLayout();
    };
    const positionAt = (x,y) => {
      const rect = map.getBoundingClientRect();
      return {x:x-rect.left,y:y-rect.top};
    };
    handle.addEventListener('pointerdown',event=>{
      if (!map || event.button!==0) return;
      const rect = item.element.getBoundingClientRect();
      pointer = {id:event.pointerId,x:event.clientX-rect.left,y:event.clientY-rect.top};
      handle.setPointerCapture(event.pointerId);
      event.stopPropagation();
    });
    handle.addEventListener('pointermove',event=>{
      if (pointer?.id!==event.pointerId) return;
      item.drag = positionAt(event.clientX-pointer.x,event.clientY-pointer.y);
      scheduleLayout();
    });
    handle.addEventListener('pointerup',event=>{
      if (pointer?.id!==event.pointerId) return;
      if (item.drag) commit(item.drag);
      pointer = undefined;
    });
    handle.addEventListener('pointercancel',()=>{
      pointer = item.drag = undefined;
      if (!item.pin.positions?.[screen()] && !item.pin.positions?.wide) {
        item.element.classList.remove('vtt-inventory-pin-placed');
        item.element.style.visibility = '';
      }
      scheduleLayout();
    });
    handle.addEventListener('keydown',event=>{
      const direction = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[event.key];
      if (!map || !direction) return;
      event.preventDefault();
      event.stopPropagation();
      const rect = item.element.getBoundingClientRect();
      commit(positionAt(rect.left+direction[0]*12,rect.top+direction[1]*12));
    });
    return handle;
  }
  function render() {
    const projected = pins.flatMap(pin => {
      const hero = heroes.find(card=>card.id === pin.hero);
      const entry = rows.find(row=>row.holder === pin.hero && row.id === pin.entry);
      return hero && entry ? [{pin, name:entry.name, heroName:hero.name, quantity:entry.quantity}] : [];
    });
    const state = JSON.stringify(projected);
    if (state === last) return;
    last = state;
    const active = document.activeElement;
    const activePin = active?.dataset.pinFocus;
    visible.hidden = !projected.some(({pin})=>!pin.hidden);
    group.hidden = projected.length === 0;
    items = projected.filter(({pin})=>!pin.hidden).map(({pin,name,heroName,quantity})=>{
      const element = document.createElement('div');
      element.className = 'vtt-inventory-pin-item';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary vtt-inventory-pin';
      button.dataset.pinFocus = `open:${pin.hero}:${pin.entry}`;
      button.textContent = `${name} · ${quantity}`;
      button.setAttribute('aria-label',`${heroName}: ${name} · ${quantity}`);
      button.onclick = ()=>openSource(pin.hero,pin.entry);
      const item = {pin,element};
      element.append(button,addHandle(item,`${heroName}: ${name}`));
      return item;
    });
    visible.replaceChildren(...items.map(item=>item.element));
    scheduleLayout();
    options.replaceChildren(...projected.map(({pin,name,heroName})=>{
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.dataset.pinFocus = `show:${pin.hero}:${pin.entry}`;
      box.checked = !pin.hidden;
      box.onchange = ()=>{ pin.hidden = !box.checked; write(); render(); };
      label.append(box,`${heroName}: ${name}`);
      return label;
    }));
    if (activePin && !active.isConnected) {
      const selector = `[data-pin-focus="${CSS.escape(activePin)}"]`;
      (visible.querySelector(selector) ?? options.querySelector(selector))?.focus({preventScroll:true});
    }
  }
  return {
    update(player, cards, inventory) {
      const key = player ? `hexcrawl:inventory-pins:v1:${room}:${player}` : undefined;
      if (key !== storageKey) {
        storageKey = key;
        pins = [];
        try {
          const saved = key && JSON.parse(localStorage.getItem(key) ?? '[]');
          if (Array.isArray(saved)) pins = saved.filter(pin=>typeof pin?.hero === 'string' && typeof pin?.entry === 'string')
            .map(({hero,entry,hidden,positions})=>({
              hero,entry,hidden:hidden === true,
              positions:Object.fromEntries(['wide','narrow'].flatMap(size=>{
                const point = positions?.[size];
                return Number.isFinite(point?.x) && Number.isFinite(point?.y) ? [[size,{x:point.x,y:point.y}]] : [];
              }))
            }));
        } catch { /* A damaged setting does not affect the inventory. */ }
      }
      heroes = player ? cards : [];
      rows = player ? inventory : [];
      render();
    },
    pin(hero, entry) {
      if (!storageKey || !heroes.some(card=>card.id === hero) || !rows.some(row=>row.holder === hero && row.id === entry)) return;
      const found = pins.find(pin=>pin.hero === hero && pin.entry === entry);
      if (found) found.hidden = false;
      else pins.push({hero,entry,hidden:false});
      write();
      render();
    }
  };
}
