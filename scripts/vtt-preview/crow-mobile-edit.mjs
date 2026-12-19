// Contextual item moves save themselves; only the full form uses these actions.
export function syncCrowEditActions(form, needsActions) {
  const visible = needsActions || Boolean(form.querySelector(
    'details.crow-identity-edit[open], details.vtt-crow-sheet[open]'));
  const actions = form.querySelector(':scope > .controls');
  if (actions) actions.hidden = !visible;
  return visible;
}

export function bindCrowEditActions(form, needsActions) {
  const refresh = () => syncCrowEditActions(form, needsActions());
  form.addEventListener('toggle', refresh, true);
  refresh();
  return () => form.removeEventListener('toggle', refresh, true);
}

// Keep the single native submit action within reach while a Crows field has focus.
export function bindCrowMobileEdit(form,withSubmit=true) {
  const activeAttribute=withSubmit?'data-crow-mobile-edit':'data-crow-mobile-inline';
  const panel = form.closest('.side-panel');
  const media = matchMedia('(max-width:900px)');
  const viewport = window.visualViewport;
  let frame = 0;
  let focused;
  function refresh() {
    frame = 0;
    if (!media.matches || !focused || !form.contains(focused) || !focused.getClientRects().length) {
      form.removeAttribute(activeAttribute);
      panel?.style.removeProperty('--crow-keyboard-inset');
      return;
    }
    const top = viewport?.offsetTop ?? 0;
    const left = viewport?.offsetLeft ?? 0;
    const bottom = top + (viewport?.height ?? innerHeight);
    const right = left + (viewport?.width ?? innerWidth);
    form.style.setProperty('--crow-save-bottom', `${Math.max(0,innerHeight-bottom)+8}px`);
    form.style.setProperty('--crow-save-right', `${Math.max(0,innerWidth-right)+8}px`);
    form.setAttribute(activeAttribute,'');
    panel?.style.setProperty('--crow-keyboard-inset',`${Math.max(0,innerHeight-bottom)}px`);
    // Move just the sheet's scroller, never the document or map; don't scroll to Save.
    if (focused.matches('input:not([type=hidden]), textarea, select') && panel) {
      const field = focused.getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      const min = Math.max(bounds.top,top)+8;
      const max = Math.min(bounds.bottom,bottom-(withSubmit?62:8));
      if (field.bottom > max || field.top < min) {
        const delta = field.height > max-min || field.top < min ? field.top-min : field.bottom-max;
        panel.scrollTop += delta;
      }
    }
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(refresh);
  }
  function onFocus(event) {
    focused = event.target;
    queue();
  }
  function onBlur(event) {
    focused = form.contains(event.relatedTarget) ? event.relatedTarget : undefined;
    queue();
  }
  form.addEventListener('focusin',onFocus);
  form.addEventListener('focusout',onBlur);
  window.addEventListener('resize',queue);
  viewport?.addEventListener('resize',queue);
  viewport?.addEventListener('scroll',queue);
  return () => {
    cancelAnimationFrame(frame);
    form.removeAttribute(activeAttribute);
    panel?.style.removeProperty('--crow-keyboard-inset');
    form.removeEventListener('focusin',onFocus);
    form.removeEventListener('focusout',onBlur);
    window.removeEventListener('resize',queue);
    viewport?.removeEventListener('resize',queue);
    viewport?.removeEventListener('scroll',queue);
  };
}
