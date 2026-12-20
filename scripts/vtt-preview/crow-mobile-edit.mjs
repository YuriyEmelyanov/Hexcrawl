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

// The mobile workspace scrolls independently of the visual viewport. The
// native top layer escapes its clipping without moving either renderer’s DOM.
export function bindCrowCreateMenuLayout(menu) {
  const strip=menu.closest('.crow-hero-strip')??menu.parentElement;
  const trigger=menu.querySelector('.crow-create-toggle');
  if(!strip||!trigger)return ()=>{};
  let frame=0;
  const viewport=window.visualViewport;
  const supportsPopover=typeof HTMLElement.prototype.showPopover==='function';
  const mobile=window.matchMedia('(max-width:900px)');
  function place(){
    frame=0;
    const items=menu.querySelector('.crow-add-options:not([hidden])');
    const useTopLayer=supportsPopover&&mobile.matches;
    const focused=document.activeElement;
    for(const old of menu.querySelectorAll('.crow-add-options[popover]')){
      if(!useTopLayer||old!==items||!trigger.getClientRects().length){
        old.hidePopover();
        old.removeAttribute('popover');
      }
    }
    if(!items||!trigger.getClientRects().length)return;
    const box=strip.getBoundingClientRect(), anchor=trigger.getBoundingClientRect();
    const viewLeft=viewport?.offsetLeft??0;
    const viewWidth=Math.min(document.documentElement.clientWidth,viewport?.width??innerWidth);
    const left=Math.max(box.left,viewLeft+4),right=Math.min(box.right,viewLeft+viewWidth-4);
    if(right<=left)return;
    if(useTopLayer&&!items.matches(':popover-open')){
      items.setAttribute('popover','manual');
      items.showPopover();
      if(focused instanceof HTMLElement&&items.contains(focused))focused.focus({preventScroll:true});
    }
    items.style.setProperty('--crow-menu-max-width',right-left+'px');
    // scrollHeight exposes the full menu without resetting an open menu's
    // scroll position on each visualViewport event.
    const actual=items.getBoundingClientRect();
    const naturalHeight=items.scrollHeight+items.offsetHeight-items.clientHeight;
    const top=(viewport?.offsetTop??0)+4;
    const bottom=top+(viewport?.height??innerHeight)-8;
    const below=Math.max(0,bottom-anchor.bottom),above=Math.max(0,anchor.top-top);
    const aboveFirst=naturalHeight>below&&above>below;
    const height=Math.min(naturalHeight,aboveFirst?above:below);
    const menuLeft=Math.max(left,Math.min(anchor.left,right-actual.width));
    const menuTop=Math.max(top,Math.min(aboveFirst?anchor.top-height:anchor.bottom,bottom-height));
    items.style.setProperty('--crow-menu-max-height',height+'px');
    items.style.setProperty('--crow-menu-left',menuLeft-(useTopLayer?0:box.left)+'px');
    items.style.setProperty('--crow-menu-top',menuTop-(useTopLayer?0:box.top)+'px');
  }
  function queue(){if(!frame)frame=requestAnimationFrame(place);}
  const observer=new MutationObserver(()=>{cancelAnimationFrame(frame);place();});
  observer.observe(menu,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  const size=new ResizeObserver(queue);
  size.observe(strip);size.observe(trigger);
  window.addEventListener('resize',queue);window.addEventListener('scroll',queue,true);
  viewport?.addEventListener('resize',queue);viewport?.addEventListener('scroll',queue);
  queue();
  return ()=>{
    observer.disconnect();size.disconnect();cancelAnimationFrame(frame);
    window.removeEventListener('resize',queue);window.removeEventListener('scroll',queue,true);
    viewport?.removeEventListener('resize',queue);viewport?.removeEventListener('scroll',queue);
  };
}
