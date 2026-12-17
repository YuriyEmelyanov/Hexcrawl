const gap = 6;

export function widgetScreen() {
  return matchMedia('(max-width:900px)').matches ? 'narrow' : 'wide';
}

export function widgetViewport() {
  const view = window.visualViewport;
  return view
    ? {left:view.offsetLeft,top:view.offsetTop,right:view.offsetLeft+view.width,bottom:view.offsetTop+view.height}
    : {left:0,top:0,right:innerWidth,bottom:innerHeight};
}

export function bindWidgetGrip(handle, widget, map, preview, commit) {
  const controller = new AbortController();
  const options = {signal:controller.signal};
  let pointer, draft;
  const relative = (x,y) => {
    const bounds = map.getBoundingClientRect();
    return {x:x-bounds.left,y:y-bounds.top};
  };
  handle.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    const bounds = widget.getBoundingClientRect();
    pointer = {id:event.pointerId,x:event.clientX-bounds.left,y:event.clientY-bounds.top};
    handle.setPointerCapture(event.pointerId);
    event.stopPropagation();
  }, options);
  handle.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    draft = relative(event.clientX-pointer.x,event.clientY-pointer.y);
    preview(draft);
  }, options);
  handle.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    if (draft) commit(draft);
    pointer = draft = undefined;
  }, options);
  handle.addEventListener('lostpointercapture', () => {
    if (pointer) preview(undefined);
    pointer = draft = undefined;
  }, options);
  handle.addEventListener('keydown', event => {
    const direction = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = widget.getBoundingClientRect();
    commit(relative(rect.left+direction[0]*12,rect.top+direction[1]*12));
  }, options);
  return () => controller.abort();
}

export function visibleWidgetArea(map, viewport) {
  const left = Math.max(map.left, viewport.left) + gap;
  const top = Math.max(map.top, viewport.top) + gap;
  const right = Math.min(map.right, viewport.right) - gap;
  const bottom = Math.min(map.bottom, viewport.bottom) - gap;
  return {left, top, right, bottom};
}

export function placeMapWidget(area, size, desired, obstacles) {
  const right = area.right - size.width;
  const bottom = area.bottom - size.height;
  if (right < area.left || bottom < area.top) return;
  const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
  const x = clamp(desired.x,area.left,right);
  const y = clamp(desired.y,area.top,bottom);
  const xs = new Set([x,area.left,right]);
  const ys = new Set([y,area.top,bottom]);
  for (const rect of obstacles) {
    xs.add(clamp(rect.left-size.width-gap,area.left,right));
    xs.add(clamp(rect.right+gap,area.left,right));
    ys.add(clamp(rect.top-size.height-gap,area.top,bottom));
    ys.add(clamp(rect.bottom+gap,area.top,bottom));
  }
  let best, distance = Infinity;
  for (const left of xs) {
    for (const top of ys) {
      const score = Math.abs(left-x) + Math.abs(top-y);
      if (score >= distance || obstacles.some(rect =>
        left < rect.right+gap && left+size.width+gap > rect.left &&
        top < rect.bottom+gap && top+size.height+gap > rect.top)) continue;
      best = {x:left,y:top};
      distance = score;
    }
  }
  return best;
}
