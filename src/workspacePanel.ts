type Side = 'left' | 'right';
type Preferences = {side: Side; width?: number; height?: number; collapsed: boolean};

const storageKey = (scope: string) => 'hexcrawl:workspace-panel:v1:' + scope;
const defaults: Preferences = {side:'left',collapsed:false};
const narrowScreen = '(max-width: 900px)';
const defaultDesktopWidth = 320;

export function readWorkspacePanel(scope: string): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(scope)) ?? 'null');
    const validSize = (value: unknown) => value === undefined ||
      (typeof value === 'number' && Number.isSafeInteger(value) && value > 0);
    if (stored && (stored.side === 'left' || stored.side === 'right') &&
        typeof stored.collapsed === 'boolean' && validSize(stored.width) && validSize(stored.height)) {
      return {side:stored.side, collapsed:stored.collapsed, width:stored.width, height:stored.height};
    }
    if (stored === null) return {...defaults};
  } catch { /* Invalid JSON or storage unavailable. */ }
  try { localStorage.removeItem(storageKey(scope)); } catch { /* Storage is optional. */ }
  return {...defaults};
}

export const workspacePanelLabels = {
  ru:{size:'Размер панели',drag:'Перетащите панель'},
  en:{size:'Panel size',drag:'Drag panel'}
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
      vertical, defaultSize:defaultDesktopWidth,min:248,max:space * .52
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
  },{signal,capture:true});
  const restoreSize = () => {
    if (resizing || drag || preferences.collapsed) return;
    change(mobile.matches ? {height:undefined} : {width:undefined});
    save();
  };
  handle.addEventListener('dblclick', restoreSize, {signal});
  // Touch browsers do not reliably synthesize dblclick on a separator.
  let previousTap: {time:number; x:number; y:number} | undefined;
  let touchStart: {time:number; x:number; y:number} | undefined;
  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const bounds = measure();
    touchStart = event.pointerType === 'touch'
      ? {time:event.timeStamp,x:event.clientX,y:event.clientY} : undefined;
    if (!touchStart) previousTap = undefined;
    resizing = {id:event.pointerId,start:bounds.vertical ? event.clientY : event.clientX,
      size:sizeIn(bounds,bounds.vertical ? preferences.height : preferences.width),
      sign:bounds.vertical || preferences.side === 'right' ? -1 : 1};
    handle.setPointerCapture(event.pointerId);
  },{signal});
  handle.addEventListener('pointermove', event => {
    if (resizing?.id !== event.pointerId) return;
    if (touchStart) {
      if (Math.hypot(event.clientX - touchStart.x,event.clientY - touchStart.y) < 5) return;
      touchStart = previousTap = undefined;
    }
    const position = mobile.matches ? event.clientY : event.clientX;
    pending = resizing.size + (position - resizing.start) * resizing.sign;
    if (!frame) frame = requestAnimationFrame(commitPending);
  },{signal});
  const done = (event: PointerEvent) => {
    if (resizing?.id !== event.pointerId) return;
    commitPending();
    resizing = undefined;
    const tap = touchStart && event.type === 'pointerup' && event.timeStamp - touchStart.time < 300
      ? touchStart : undefined;
    touchStart = undefined;
    if (tap && previousTap && tap.time - previousTap.time < 400 &&
        Math.hypot(tap.x - previousTap.x,tap.y - previousTap.y) < 24) {
      previousTap = undefined;
      restoreSize();
      return;
    }
    previousTap = tap;
    save();
  };
  for (const type of ['pointerup','pointercancel','lostpointercapture'] as const) {
    handle.addEventListener(type,done,{signal});
  }
  handle.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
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
    fitChatToViewport();
  },{signal});
  const visualViewport = window.visualViewport;
  let viewportWidth = window.innerWidth;
  let restingHeight = window.innerHeight;
  let previousChatSize = '';
  let restoreChatLayout: (() => void) | undefined;
  let sendPointer: number | undefined;
  function fitChatToViewport() {
    if (signal.aborted || sendPointer !== undefined) return;
    const editor = document.activeElement;
    const form = root.querySelector<HTMLElement>('.vtt-chat [data-message]');
    const focusInChat = !!editor && form?.contains(editor);
    const viewportHeight = window.innerHeight;
    if (viewportWidth !== window.innerWidth || !focusInChat) {
      viewportWidth = window.innerWidth;
      restingHeight = viewportHeight;
    }
    const visibleHeight = Math.round(visualViewport?.height ?? viewportHeight);
    const visibleTop = visualViewport?.offsetTop ?? 0;
    const keyboard = focusInChat && mobile.matches && (visualViewport?.scale ?? 1) === 1 &&
      Math.max(restingHeight,viewportHeight) - visibleHeight > 80;
    const offset = Math.max(0,Math.round(visibleTop - root.getBoundingClientRect().top));
    const size = keyboard ? offset + ':' + visibleHeight : '';
    if (size === previousChatSize) return;
    const sidebar = root.querySelector<HTMLElement>('.side-panel');
    const history = root.querySelector<HTMLElement>('.vtt-chat > ol');
    const historyTop = history?.scrollTop ?? 0;
    const isFollowing = history ? history.scrollHeight - historyTop - history.clientHeight <= 4 : false;
    const restoreAnchor = mapAnchor(root);
    if (keyboard) {
      if (!previousChatSize) {
        const sidebarTop = sidebar?.scrollTop ?? 0;
        restoreChatLayout = () => {
          restoreAnchor();
          if (sidebar) sidebar.scrollTop = sidebarTop;
        };
      }
      root.style.setProperty('--workspace-chat-viewport',visibleHeight + 'px');
      root.style.setProperty('--workspace-chat-top',offset + 'px');
      root.setAttribute('data-workspace-chat-keyboard','');
      restoreAnchor();
      if (sidebar && form) {
        const bottom = Math.min(visibleTop + visibleHeight,sidebar.getBoundingClientRect().bottom);
        const overshoot = form.getBoundingClientRect().bottom - bottom;
        if (overshoot > 0) sidebar.scrollTop += overshoot + 4;
      }
    } else {
      clearChatLayout();
      restoreChatLayout?.();
      restoreChatLayout = undefined;
      restingHeight = viewportHeight;
    }
    if (history) history.scrollTop = isFollowing ? history.scrollHeight : historyTop;
    previousChatSize = size;
  }
  function clearChatLayout() {
    root.removeAttribute('data-workspace-chat-keyboard');
    root.style.removeProperty('--workspace-chat-viewport');
    root.style.removeProperty('--workspace-chat-top');
  }
  visualViewport?.addEventListener('resize', fitChatToViewport, {signal});
  visualViewport?.addEventListener('scroll', fitChatToViewport, {signal});
  root.addEventListener('pointerdown', event => {
    if (previousChatSize && event.target instanceof Element && event.target.closest('.vtt-chat [data-message] button')) {
      // Some mobile browsers blur the input on pointerdown. Keep the button
      // in place until the click has reached the composer.
      sendPointer = event.pointerId;
    }
  },{signal,capture:true});
  const finishSendPointer = (event: PointerEvent) => {
    if (event.pointerId !== sendPointer) return;
    requestAnimationFrame(() => {
      sendPointer = undefined;
      fitChatToViewport();
    });
  };
  window.addEventListener('pointerup',finishSendPointer,{signal});
  window.addEventListener('pointercancel',finishSendPointer,{signal});
  root.addEventListener('focusin', fitChatToViewport, {signal});
  root.addEventListener('focusout', () => queueMicrotask(fitChatToViewport), {signal});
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
    anchor: () => mapAnchor(root),
    disconnect() {
      cancelDrag();
      listeners.abort();
      clearChatLayout();
      if (frame) cancelAnimationFrame(frame);
    }
  };
}
