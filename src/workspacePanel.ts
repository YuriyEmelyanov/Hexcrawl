type Side = 'left' | 'right';
type Preferences = {side: Side; width?: number; height?: number; collapsed: boolean};

const storageKey = (scope: string) => 'hexcrawl:workspace-panel:v1:' + scope;
const defaults: Preferences = {side:'left',collapsed:false};
const narrowScreen = '(max-width: 900px)';

export function readWorkspacePanel(scope: string): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(scope)) ?? 'null');
    const dimension = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 1
      ? value : undefined;
    return {
      side:stored?.side === 'right' ? 'right' : 'left',
      width:dimension(stored?.width),
      height:dimension(stored?.height),
      collapsed:stored?.collapsed === true
    };
  } catch {
    return {...defaults};
  }
}

export const workspacePanelLabels = {
  ru:{size:'Размер панели',drag:'Перетащите панель или нажмите Alt + ← / →',reset:'Сбросить расположение'},
  en:{size:'Panel size',drag:'Drag panel or press Alt + ← / →',reset:'Reset panel layout'}
};

function mapAnchor(root: HTMLElement) {
  const viewport = root.querySelector<HTMLElement>('.map-viewport');
  const stage = viewport?.querySelector<HTMLElement>('.map-stage');
  if (!viewport || !stage) return () => {};
  const before = viewport.getBoundingClientRect();
  const selected = stage.querySelector('[data-selected-hex]')?.getBoundingClientRect();
  const map = stage.getBoundingClientRect();
  const x = selected ? selected.left + selected.width / 2 : before.left + before.width / 2;
  const y = selected ? selected.top + selected.height / 2 : before.top + before.height / 2;
  return () => {
    const next = viewport.getBoundingClientRect();
    const mapNow = stage.getBoundingClientRect();
    const fit = (position: number, start: number, span: number, size?: number) => {
      if (size === undefined) return start + span / 2;
      // Scroll offsets may round to a CSS pixel.
      const inset = Math.min(span / 2, size / 2 + 1);
      return Math.min(Math.max(position,start + inset),start + span - inset);
    };
    const targetX = fit(x,next.left,next.width,selected?.width);
    const targetY = fit(y,next.top,next.height,selected?.height);
    viewport.scrollLeft += mapNow.left + x - map.left - targetX;
    viewport.scrollTop += mapNow.top + y - map.top - targetY;
  };
}

export function bindWorkspacePanel(root: HTMLElement, handle: HTMLElement, initialScope: string, onDock: (side: Side) => void) {
  let scope = initialScope;
  let preferences = readWorkspacePanel(scope);
  const mobile = window.matchMedia(narrowScreen);
  let resizing: {id:number;start:number;size:number;sign:number} | undefined;
  let frame = 0;
  let pending: number | undefined;
  const listeners = new AbortController();
  const {signal} = listeners;
  const save = () => {
    try { localStorage.setItem(storageKey(scope), JSON.stringify(preferences)); }
    catch { /* The current session can still use the controls. */ }
  };
  const measure = () => {
    const vertical = mobile.matches;
    const space = vertical ? root.clientHeight : root.clientWidth;
    return vertical ? {
      vertical, defaultSize:space / 3,
      min:Math.min(140, space * .45),max:space * .65
    } : {
      vertical, defaultSize:Math.max(320, space / 3),min:248,max:space * .52
    };
  };
  const sizeIn = (bounds: ReturnType<typeof measure>, requested: number | undefined) =>
    Math.round(Math.max(bounds.min, Math.min(requested ?? bounds.defaultSize,bounds.max)));
  const apply = () => {
    root.dataset.workspacePanel = '';
    root.dataset.panelSide = preferences.side;
    root.style.setProperty('--workspace-panel-width', preferences.width ? preferences.width + 'px' : '');
    root.style.setProperty('--workspace-panel-height', preferences.height ? preferences.height + 'px' : '');
    const bounds = measure();
    handle.setAttribute('aria-orientation',bounds.vertical ? 'horizontal' : 'vertical');
    handle.setAttribute('aria-valuemin',String(Math.round(bounds.min)));
    handle.setAttribute('aria-valuemax',String(Math.round(bounds.max)));
    handle.setAttribute('aria-valuenow',String(sizeIn(bounds,bounds.vertical ? preferences.height : preferences.width)));
  };
  const change = (patch: Partial<Preferences>) => {
    const restore = mapAnchor(root);
    preferences = {...preferences,...patch};
    apply();
    restore();
  };
  const resize = (value: number) => {
    const bounds = measure();
    const next = sizeIn(bounds,value);
    change(bounds.vertical ? {height:next} : {width:next});
  };
  const commitPending = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (pending !== undefined) resize(pending);
    pending = undefined;
  };
  // The pane follows the pointer without changing map geometry until drop.
  let drag: {id:number; x:number; origin:number; width:number; target:HTMLElement; active:boolean} | undefined;
  let ignoreClick = false;
  const dock = (side: Side) => {
    if (preferences.side === side) return;
    change({side});
    onDock(side);
    save();
  };
  const cancelDrag = () => {
    if (!drag) return;
    const {id,target} = drag;
    drag = undefined;
    delete root.dataset.dockTarget;
    root.style.removeProperty('--panel-dx');
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
  };
  root.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || drag || resizing) return;
    ignoreClick = false;
    if (mobile.matches || preferences.collapsed || !(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>('.side-panel-toggle') ??
      (event.target.matches('.vtt-panel-header,.side-panel,.map-toolbar') ? event.target as HTMLElement : null);
    const panel = root.querySelector<HTMLElement>('.side-panel');
    if (!target || !panel) return;
    const rect = panel.getBoundingClientRect();
    // Leave the native scrollbar alone.
    if (target === panel && event.clientX >= rect.left + panel.clientWidth) return;
    drag = {target,id:event.pointerId,x:event.clientX,origin:rect.left,width:rect.width,active:false};
    target.setPointerCapture(event.pointerId);
  },{signal});
  root.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const delta = event.clientX - drag.x;
    if (!drag.active && Math.abs(delta) < 6) return;
    drag.active = ignoreClick = true;
    const box = root.getBoundingClientRect();
    const left = Math.max(box.left,Math.min(box.right - drag.width,drag.origin + delta));
    root.style.setProperty('--panel-dx', (left - drag.origin) + 'px');
    const fraction = (event.clientX - box.left) / box.width;
    if (fraction < .44) root.dataset.dockTarget = 'left';
    else if (fraction > .56) root.dataset.dockTarget = 'right';
    else root.dataset.dockTarget ??= preferences.side;
  },{signal});
  root.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const side = root.dataset.dockTarget;
    cancelDrag();
    if (side === 'left' || side === 'right') dock(side);
  },{signal});
  for (const type of ['pointercancel','lostpointercapture'] as const) {
    root.addEventListener(type, event => {
      if (drag?.id === event.pointerId) cancelDrag();
    },{signal});
  }
  root.addEventListener('click', event => {
    if (!ignoreClick || event.detail === 0) return;
    ignoreClick = false;
    event.preventDefault();
    event.stopPropagation();
  },{signal,capture:true});
  window.addEventListener('blur',cancelDrag,{signal});
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && drag) {
      cancelDrag();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (mobile.matches || preferences.collapsed || drag || !event.altKey ||
        !(event.target instanceof Element) || !root.contains(event.target) ||
        !event.target.matches('.side-panel-toggle,.workspace-panel-grip')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      dock(event.key === 'ArrowLeft' ? 'left' : 'right');
    }
  },{signal,capture:true});
  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const bounds = measure();
    resizing = {id:event.pointerId,start:bounds.vertical ? event.clientY : event.clientX,
      size:sizeIn(bounds,bounds.vertical ? preferences.height : preferences.width),
      sign:bounds.vertical || preferences.side === 'right' ? -1 : 1};
    handle.setPointerCapture(event.pointerId);
  },{signal});
  handle.addEventListener('pointermove', event => {
    if (resizing?.id !== event.pointerId) return;
    const position = mobile.matches ? event.clientY : event.clientX;
    pending = resizing.size + (position - resizing.start) * resizing.sign;
    if (!frame) frame = requestAnimationFrame(commitPending);
  },{signal});
  const done = (event: PointerEvent) => {
    if (resizing?.id !== event.pointerId) return;
    commitPending();
    resizing = undefined;
    save();
  };
  for (const type of ['pointerup','pointercancel','lostpointercapture'] as const) {
    handle.addEventListener(type,done,{signal});
  }
  handle.addEventListener('keydown', event => {
    const bounds = measure();
    const grow = bounds.vertical ? 'ArrowUp' : preferences.side === 'left' ? 'ArrowRight' : 'ArrowLeft';
    const shrink = bounds.vertical ? 'ArrowDown' : preferences.side === 'left' ? 'ArrowLeft' : 'ArrowRight';
    if (![grow,shrink,'Home','End'].includes(event.key)) return;
    event.preventDefault();
    const current = sizeIn(bounds,bounds.vertical ? preferences.height : preferences.width);
    resize(event.key === 'Home' ? bounds.min : event.key === 'End' ? bounds.max : current + (event.key === grow ? 16 : -16));
    save();
  },{signal});
  window.addEventListener('resize',() => {
    cancelDrag();
    // The media query and viewport geometry have already changed. Recover
    // the selected target even when it is now outside the visible map.
    const restore = mapAnchor(root);
    apply();
    restore();
  },{signal});
  apply();
  return {
    setScope(next: string) {
      if (next !== scope) {
        cancelDrag();
        scope = next;
        const restore = mapAnchor(root);
        preferences = readWorkspacePanel(scope);
        apply();
        restore();
      }
      return {...preferences};
    },
    setCollapsed(collapsed: boolean) { preferences = {...preferences,collapsed}; save(); },
    reset() { change({...defaults,width:undefined,height:undefined}); save(); },
    anchor: () => mapAnchor(root),
    disconnect() { cancelDrag(); listeners.abort(); if (frame) cancelAnimationFrame(frame); }
  };
}
