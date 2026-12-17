export function bindVttEffectResize(handle: HTMLButtonElement) {
  const panel = handle.closest<HTMLElement>('.vtt-effect-popover')!;
  const widget = panel.parentElement!;
  const listeners = new AbortController();
  const options = {signal:listeners.signal};
  let drag: {id:number; x:number; y:number; width:number; height:number; expandsRight:boolean; expandsUp:boolean} | undefined;

  const expandsToRight = () => getComputedStyle(panel).getPropertyValue('--vtt-effect-expands-right').trim() === '1';
  const expandsUpward = () => panel.closest('[data-widget-open-vertical="above"]') !== null;

  const resize = (width: number, height: number, expandsRight: boolean, expandsUp: boolean) => {
    const bounds = panel.getBoundingClientRect();
    const availableWidth = expandsRight ? window.innerWidth - bounds.left : bounds.right;
    const maxWidth = Math.max(0, availableWidth - 16);
    const maxHeight = Math.max(0, (expandsUp ? bounds.bottom : window.innerHeight - Math.max(0, bounds.top)) - 16);
    const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
    widget.style.setProperty('--vtt-effect-width', limit(width, 208, maxWidth) + 'px');
    widget.style.setProperty('--vtt-effect-height', limit(height, 128, maxHeight) + 'px');
  };

  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const {width, height} = panel.getBoundingClientRect();
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, width, height, expandsRight:expandsToRight(), expandsUp:expandsUpward()};
    handle.setPointerCapture(event.pointerId);
  }, options);
  handle.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const deltaX = event.clientX - drag.x;
    const deltaY = event.clientY - drag.y;
    resize(drag.width + (drag.expandsRight ? deltaX : -deltaX),
      drag.height + (drag.expandsUp ? -deltaY : deltaY),drag.expandsRight,drag.expandsUp);
  }, options);
  handle.addEventListener('lostpointercapture', () => { drag = undefined; }, options);
  handle.addEventListener('keydown', event => {
    const {width, height} = panel.getBoundingClientRect();
    const step = event.shiftKey ? 32 : 12;
    const expandsRight = expandsToRight();
    const expandsUp = expandsUpward();
    const horizontalStep = expandsRight ? step : -step;
    const verticalStep = expandsUp ? -step : step;
    if (event.key === 'ArrowLeft') resize(width - horizontalStep,height,expandsRight,expandsUp);
    else if (event.key === 'ArrowRight') resize(width + horizontalStep,height,expandsRight,expandsUp);
    else if (event.key === 'ArrowDown') resize(width,height + verticalStep,expandsRight,expandsUp);
    else if (event.key === 'ArrowUp') resize(width,height - verticalStep,expandsRight,expandsUp);
    else return;
    event.preventDefault();
  }, options);
  return () => listeners.abort();
}
