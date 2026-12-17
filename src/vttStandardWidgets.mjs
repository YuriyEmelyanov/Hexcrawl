import {bindWidgetGrip,placeMapWidget,visibleWidgetArea,widgetScreen,widgetViewport} from './vttWidgetPosition.mjs';

const labels = {
  calendar:{ru:'Дата и время',en:'Date and time'},
  weather:{ru:'Погода',en:'Weather'},
  effects:{ru:'Эффекты',en:'Effects'}
};

export function mountStandardMapWidgets(host, map, language, settings, defaultHidden = []) {
  const listener = new AbortController();
  const options = {signal:listener.signal};
  const items = new Map();
  let frame = 0, storageKey, saved = {};
  const view = window.visualViewport;
  const group = document.createElement('fieldset');
  group.className = 'vtt-widget-settings-row';
  const legend = document.createElement('legend');
  legend.textContent = language === 'ru' ? 'На этой карте' : 'On this map';
  group.append(legend);

  function write() {
    try {
      if (storageKey) localStorage.setItem(storageKey,JSON.stringify(saved));
    } catch { /* The current tab still has its layout. */ }
  }

  function setting(kind) {
    return saved[kind] ?? (saved[kind] = {});
  }

  const hidden = kind => saved[kind]?.hidden ?? defaultHidden.includes(kind);
  const toggles = Object.entries(labels).map(([kind,titles]) => {
    const box = document.createElement('input');
    box.type = 'checkbox';
    const label = document.createElement('label');
    label.append(box,titles[language]);
    group.append(label);
    box.addEventListener('change',()=>{
      setting(kind).hidden = !box.checked;
      write();
      schedule();
    },options);
    return {box,kind};
  });
  settings?.append(group);

  function restoreEffectSize(element) {
    const widget = element.querySelector('.vtt-effect-widget');
    if (!widget) return;
    for (const axis of ['width','height']) {
      const size = saved.effects?.size?.[axis];
      if (size) widget.style.setProperty('--vtt-effect-'+axis,size+'px');
      else widget.style.removeProperty('--vtt-effect-'+axis);
    }
  }

  function collect() {
    const current = new Set(host.querySelectorAll(':scope > [data-map-widget]'));
    for (const [element,item] of items) {
      if (current.has(element)) continue;
      item.dispose();
      resize.unobserve(element);
      items.delete(element);
    }
    for (const element of current) {
      if (items.has(element)) continue;
      const kind = element.dataset.mapWidget;
      const handle = element.querySelector('.vtt-standard-widget-grip');
      if (!handle || !Object.hasOwn(labels,kind)) continue;
      element.dataset.widgetReady = '';
      handle.setAttribute('aria-label',(language === 'ru' ? 'Переместить виджет: ' : 'Move widget: ')+labels[kind][language]);
      const item = {element,kind};
      item.dispose = bindWidgetGrip(handle,element,map,position=>{
        item.drag = position;
        schedule();
      },position=>{
        setting(kind)[widgetScreen()] = position;
        item.drag = undefined;
        write();
        schedule();
      });
      items.set(element,item);
      resize.observe(element);
      if (kind === 'effects') restoreEffectSize(element);
    }
  }

  function layout() {
    frame = 0;
    collect();
    const mapBounds = map.getBoundingClientRect();
    const area = visibleWidgetArea(mapBounds,widgetViewport());
    const screen = widgetScreen();
    for (const {element,kind} of items.values()) {
      const hide = hidden(kind);
      element.toggleAttribute('data-widget-hidden',hide);
      if (hide && kind === 'effects') {
        const details = element.querySelector('details.vtt-effect-widget[open]');
        if (details) details.open = false;
        // Close the editor without remounting its widget or resizing it.
        element.querySelector('button.vtt-effect-trigger[aria-expanded="true"]')?.click();
      }
    }
    for (const {box,kind} of toggles) box.checked = !hidden(kind);
    const position = item => item.drag ?? saved[item.kind]?.[screen] ?? saved[item.kind]?.wide;
    const rects = elements => Array.from(elements,element=>element.getBoundingClientRect()).filter(rect=>rect.width && rect.height);
    const obstacles = [
      ...rects(host.querySelectorAll(':scope > .jr-widget, .vtt-inventory-pin-placed')),
      ...rects(document.querySelectorAll('.vtt-panel-header,.workspace-map-overlay > .header-links,.workspace-map-overlay > .vtt-preview-entry')),
      ...rects(Array.from(items.values()).filter(item=>!position(item)).map(item=>item.element))
    ];
    for (const item of items.values()) {
      const {element} = item;
      const point = position(item);
      element.toggleAttribute('data-widget-placed',Boolean(point));
      if (!point) {
        element.style.removeProperty('visibility');
        delete element.dataset.widgetOpenSide;
        delete element.dataset.widgetOpenVertical;
        continue;
      }
      const {width,height} = element.getBoundingClientRect();
      if (!width || !height) continue;
      const placed = placeMapWidget(area,{width,height},{x:mapBounds.left+point.x,y:mapBounds.top+point.y},obstacles);
      element.style.visibility = placed ? '' : 'hidden';
      if (!placed) continue;
      element.style.left = placed.x+'px';
      element.style.top = placed.y+'px';
      const center = placed.x + width/2;
      const right = center < (area.left+area.right)/2;
      const above = placed.y > (area.top+area.bottom)/2;
      element.dataset.widgetOpenSide = right ? 'right' : 'left';
      element.dataset.widgetOpenVertical = above ? 'above' : 'below';
      element.style.setProperty('--vtt-widget-room-width',Math.max(1,right ? area.right-placed.x : placed.x+width-area.left)+'px');
      element.style.setProperty('--vtt-widget-room-height',Math.max(1,above ? placed.y-area.top : area.bottom-placed.y-height-6)+'px');
      obstacles.push({left:placed.x,top:placed.y,right:placed.x+width,bottom:placed.y+height});
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(layout);
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(map);
  resize.observe(host);
  const mutations = new MutationObserver(schedule);
  mutations.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open']});
  window.addEventListener('resize',schedule,options);
  window.addEventListener('scroll',schedule,options);
  view?.addEventListener('resize',schedule,options);
  view?.addEventListener('scroll',schedule,options);
  const saveEffectSize = event => {
    const handle = event.target.closest('.vtt-effect-resize');
    if (!handle || (event.type === 'keydown' && !event.key.startsWith('Arrow'))) return;
    const widget = handle.closest('.vtt-effect-widget');
    const width = Number.parseFloat(widget.style.getPropertyValue('--vtt-effect-width'));
    const height = Number.parseFloat(widget.style.getPropertyValue('--vtt-effect-height'));
    if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
      setting('effects').size = {width,height};
      write();
    }
  };
  host.addEventListener('pointerup',saveEffectSize,options);
  host.addEventListener('keydown',saveEffectSize,options);

  return {
    useProfile(profile) {
      const next = profile && 'hexcrawl:standard-widget-layout:v1:'+profile;
      if (next === storageKey) return;
      storageKey = next;
      saved = {};
      for (const item of items.values()) item.drag = undefined;
      try {
        const restored = next && JSON.parse(localStorage.getItem(next) ?? '{}');
        for (const kind of Object.keys(labels)) {
          if (typeof restored?.[kind]?.hidden === 'boolean') setting(kind).hidden = restored[kind].hidden;
          for (const screen of ['wide','narrow']) {
            const point = restored?.[kind]?.[screen];
            if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) setting(kind)[screen] = {x:point.x,y:point.y};
          }
        }
        const {width,height} = restored?.effects?.size ?? {};
        if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) setting('effects').size = {width,height};
      } catch { /* Ignore damaged preferences. */ }
      for (const item of items.values()) if (item.kind === 'effects') restoreEffectSize(item.element);
      schedule();
    },
    dispose() {
      listener.abort();
      resize.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(frame);
      group.remove();
      for (const {element,dispose} of items.values()) {
        dispose();
        delete element.dataset.widgetReady;
        delete element.dataset.widgetPlaced;
        delete element.dataset.widgetOpenSide;
        delete element.dataset.widgetOpenVertical;
        delete element.dataset.widgetHidden;
        element.style.removeProperty('visibility');
      }
    }
  };
}
