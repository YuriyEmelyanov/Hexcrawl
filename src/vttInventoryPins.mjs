import {bindWidgetGrip,placeMapWidget,visibleWidgetArea,widgetScreen,widgetViewport} from './vttWidgetPosition.mjs';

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
  const controls = () => [...host.children,...host.querySelectorAll('.vtt-effect-popover, .vtt-calendar-editor'),
    ...document.querySelectorAll('.vtt-panel-header')]
    .filter(element=>element!==visible && !element.hidden)
    .map(element=>element.getBoundingClientRect()).filter(rect=>rect.width && rect.height);

  function layout() {
    frame = 0;
    if (!map || !items.length) return;
    const bounds = map.getBoundingClientRect();
    const area = visibleWidgetArea(bounds,widgetViewport());
    const positionOf = item => item.drag ?? item.pin.positions?.[widgetScreen()] ?? item.pin.positions?.wide;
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
    if (map) bindWidgetGrip(handle,item.element,map,position=>{
      item.drag = position;
      if (!position && !item.pin.positions?.[widgetScreen()] && !item.pin.positions?.wide) {
        item.element.classList.remove('vtt-inventory-pin-placed');
        item.element.style.visibility = '';
      }
      scheduleLayout();
    },position=>{
      item.pin.positions = {...item.pin.positions,[widgetScreen()]:position};
      item.drag = undefined;
      write();
      scheduleLayout();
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
