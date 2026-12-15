// The only persisted data is a link to a hero and an inventory entry.
export function mountInventoryPins(host, settings, room, language, openSource) {
  const ru = language === 'ru';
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
  let last = '';

  function write() {
    try { if (storageKey) localStorage.setItem(storageKey,JSON.stringify(pins)); } catch { /* Still available this visit. */ }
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
    visible.replaceChildren(...projected.filter(({pin})=>!pin.hidden).map(({pin,name,heroName,quantity})=>{
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary vtt-inventory-pin';
      button.dataset.pinFocus = `open:${pin.hero}:${pin.entry}`;
      button.textContent = `${name} · ${quantity}`;
      button.setAttribute('aria-label',`${heroName}: ${name} · ${quantity}`);
      button.onclick = ()=>openSource(pin.hero,pin.entry);
      return button;
    }));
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
            .map(({hero,entry,hidden})=>({hero,entry,hidden:hidden === true}));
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
