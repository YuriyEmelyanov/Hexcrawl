export function bindVttEffectResize(handle: HTMLButtonElement) {
  const panel = handle.closest<HTMLElement>('.vtt-effect-popover')!;
  const widget = panel.parentElement!;
  const listeners = new AbortController();
  const options = {signal:listeners.signal};
  let drag: {id:number; x:number; y:number; width:number; height:number} | undefined;

  const resize = (width: number, height: number) => {
    const bounds = panel.getBoundingClientRect();
    const maxWidth = Math.max(0, bounds.right - 16);
    const maxHeight = Math.max(0, window.innerHeight - Math.max(0, bounds.top) - 16);
    const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
    widget.style.setProperty('--vtt-effect-width', limit(width, 208, maxWidth) + 'px');
    widget.style.setProperty('--vtt-effect-height', limit(height, 128, maxHeight) + 'px');
  };

  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const {width, height} = panel.getBoundingClientRect();
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, width, height};
    handle.setPointerCapture(event.pointerId);
  }, options);
  handle.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    resize(drag.width + drag.x - event.clientX, drag.height + event.clientY - drag.y);
  }, options);
  handle.addEventListener('lostpointercapture', () => { drag = undefined; }, options);
  handle.addEventListener('keydown', event => {
    const {width, height} = panel.getBoundingClientRect();
    const step = event.shiftKey ? 32 : 12;
    if (event.key === 'ArrowLeft') resize(width + step, height);
    else if (event.key === 'ArrowRight') resize(width - step, height);
    else if (event.key === 'ArrowDown') resize(width, height + step);
    else if (event.key === 'ArrowUp') resize(width, height - step);
    else return;
    event.preventDefault();
  }, options);
  return () => listeners.abort();
}
