const gap = 6;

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
