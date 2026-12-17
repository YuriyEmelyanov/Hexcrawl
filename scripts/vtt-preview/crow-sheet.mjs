import {crowWalking} from './crow-walking.mjs';
import {crowRestBlocked, crowWearableLimit, crowWornCount} from './crow-wearables.mjs';

const fields = [
  ['background','Предыстория','Background'], ['trait','Черта','Trait'],
  ['skills','Специализации','Specialties'], ['feature','Примета','Distinctive feature'],
  ['mind','Разум','Mind',-1], ['strength','Сила','Strength',-1], ['agility','Ловкость','Agility',-1],
  ['stamina','Выносливость','Stamina',0], ['maxStamina','Макс. выносливость','Max stamina',0],
  ['effort','Усилие','Effort',0], ['maxEffort','Макс. усилие','Max effort',0],
  ['speed','Скорость','Speed',0], ['xp','Опыт','Experience',0],
  ['ad','Защита брони','Armor defense',0], ['maxAd','Макс. защита брони','Max armor defense',0],
  ['village','Деревня','Village'], ['npc','Житель','Villager'],
  ['relationship','Отношение','Relationship'], ['benefit','Выгода связи','Relationship benefit'],
  ['notes','Заметки','Notes']
];
const conditions = [
  ['Blessed','Благословлён'], ['Grabbed','Схвачен'], ['Prone','Сбит с ног'],
  ['Vulnerable','Уязвим'], ['Unconscious','Без сознания'], ['Weakened','Ослаблен']
];

// A keyboard command can replace or disable its trigger before the form opens.
export function focusCrowName(name, trigger) {
  const active = name.ownerDocument.activeElement;
  if ((active === trigger || active === name.ownerDocument.body) && !name.disabled && name.getClientRects().length) {
    name.focus();
  }
}

export function createCrowSheet(host, ru) {
  const box = document.createElement('details');
  box.className = 'vtt-crow-sheet';
  const summary = document.createElement('summary');
  const resources = document.createElement('p');
  resources.setAttribute('aria-live', 'polite');
  const reason = document.createElement('button');
  reason.type = 'button';
  reason.className = 'direct-value';
  reason.textContent = ru ? 'Почему снизилась скорость?' : 'Why did speed drop?';
  reason.hidden = true;
  reason.setAttribute('aria-expanded','false');
  const speedReason = document.createElement('p');
  speedReason.hidden = true;
  speedReason.id = 'crow-speed-' + crypto.randomUUID();
  speedReason.dataset.crowSpeedReason = '';
  reason.setAttribute('aria-controls',speedReason.id);
  const speedFieldLink = document.createElement('button');
  speedFieldLink.type = 'button';
  speedFieldLink.className = 'direct-value';
  speedFieldLink.textContent = ru ? 'К полю скорости' : 'Go to speed field';
  speedFieldLink.onclick = () => {
    box.open = true;
    inputs.get('speed').focus();
  };
  const villageStatus = document.createElement('p');
  const villageControls = document.createElement('div');
  const villageLink = document.createElement('label');
  const village = document.createElement('select');
  const villageLabel = ru ? 'Деревня на карте' : 'Village on the map';
  village.setAttribute('aria-label',villageLabel);
  const openVillage = document.createElement('button');
  openVillage.type = 'button';
  openVillage.className = 'secondary';
  openVillage.textContent = ru ? 'Показать на карте' : 'Show on map';
  openVillage.hidden = villageControls.hidden = true;
  villageLink.append(villageLabel, village);
  villageControls.append(villageLink,openVillage);
  const source = document.createElement('a');
  const inputs = new Map();
  const backpack = new Map();
  let stock = [];
  let selections = new Map();
  let worn = {};
  let armorEntry = '';
  let disabled = false;
  let villageSelection = '';
  let visibleVillageName;
  source.href = 'https://www.patreon.com/mcdm/posts/crows-public-3-172281213';
  source.target = '_blank';
  source.rel = 'noreferrer';
  source.textContent = ru ? 'Crows PT3 · бета-тест · MCDM' : 'Crows PT3 · beta test · MCDM';
  box.append(summary);
  const attributes = document.createElement('div');
  attributes.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,7rem),1fr));gap:.35rem .5rem';
  const background = document.createElement('div');
  const relationships = document.createElement('div');
  box.append(attributes, background, relationships);
  for (const [key,labelRu,labelEn,min] of fields) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.textContent = ru ? labelRu : labelEn;
    if (typeof min === 'number') {
      input.type = 'number';
      input.min = String(min);
      input.max = '9999';
      input.step = '1';
    } else input.maxLength = 500;
    label.append(input);
    if (typeof min === 'number') attributes.append(label);
    else if (['village','npc','relationship','benefit'].includes(key)) relationships.append(label);
    else background.append(label);
    inputs.set(key,input);
  }
  const writtenVillage = inputs.get('village');
  const writtenVillageLabel = writtenVillage.parentElement;
  const writtenVillageCaption = writtenVillageLabel.firstChild;
  relationships.prepend(villageControls);
  const states = document.createElement('fieldset');
  const statesTitle = document.createElement('legend');
  statesTitle.textContent = ru ? 'Состояния' : 'Conditions';
  states.append(statesTitle);
  for (const [key,labelRu] of conditions) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    label.append(input, ru ? labelRu : key);
    states.append(label);
    inputs.set(key,input);
  }
  const wounds = document.createElement('fieldset');
  const woundsTitle = document.createElement('legend');
  woundsTitle.textContent = ru ? 'Раны по слотам рюкзака' : 'Wounds by backpack slot';
  wounds.append(woundsTitle);
  const causes = ru ? ['Без раны','Обычная','Голод','Истощение'] : ['No wound','Ordinary','Starvation','Exhaustion'];
  for (let slot = 1; slot <= 10; slot++) {
    const label = document.createElement('label');
    const select = document.createElement('select');
    const caption = (ru ? 'Слот ' : 'Slot ') + slot;
    select.setAttribute('aria-label', caption);
    select.append(...causes.map((cause,index) => new Option(cause, String(index))));
    label.append(caption, select);
    inputs.set('wound' + slot, select);
    const equipment = document.createElement('label');
    const item = document.createElement('select');
    const name = (ru ? 'Вещь в слоте ' : 'Item in slot ') + slot;
    item.setAttribute('aria-label',name);
    item.addEventListener('change', () => {
      if (item.value) {
        for (const [previous, entry] of selections) {
          if (previous === slot || entry !== item.value) continue;
          selections.set(previous,'');
          backpack.get(previous).value = '';
        }
      }
      selections.set(slot,item.value);
      renderEquipment();
      refreshSummary();
    });
    equipment.append(name,item);
    const slotRow = document.createElement('div');
    slotRow.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem';
    select.style.maxWidth = item.style.maxWidth = '100%';
    slotRow.append(label,equipment);
    wounds.append(slotRow);
    backpack.set(slot,item);
  }
  const equipment = document.createElement('fieldset');
  equipment.hidden = true;
  const equipmentTitle = document.createElement('legend');
  equipmentTitle.textContent = ru ? 'Надетое снаряжение' : 'Worn equipment';
  const armorLabel = document.createElement('label');
  armorLabel.textContent = ru ? 'Надетая броня' : 'Worn armor';
  const armor = document.createElement('select');
  armorLabel.append(armor);
  armor.addEventListener('change', () => {armorEntry = armor.value;});
  const wearableList = document.createElement('div');
  const wearableControls = new Map();
  const restStatus = document.createElement('p');
  restStatus.dataset.crowRestStatus = '';
  restStatus.setAttribute('role','status');
  equipment.append(equipmentTitle,armorLabel,wearableList);
  box.append(states,wounds,equipment);
  host.replaceChildren(resources, reason, speedFieldLink, speedReason, villageStatus, restStatus, box, source);
  let profile;

  function renderEquipment() {
    const packed = new Set([...backpack.values()].map(item => item.value).filter(Boolean));
    const armors = stock.filter(row => packed.has(row.id) &&
      (row.category === 'armor' || (!row.category && profile?.armorEntry === row.id)));
    if (!armors.some(row => row.id === armorEntry)) armorEntry = '';
    armor.replaceChildren(new Option(ru ? 'Без брони' : 'No armor',''),
      ...armors.map(row => new Option(row.name,row.id)));
    armor.value = armorEntry;
    armorLabel.hidden = !armors.length;
    const wearables = stock.filter(row => row.category === 'wearable' || (!row.category && profile?.wornItems?.[row.id]));
    worn = Object.fromEntries(wearables.flatMap(row => {
      const amount = Math.min(row.quantity - Number(packed.has(row.id)),worn[row.id] ?? 0);
      return amount > 0 ? [[row.id,amount]] : [];
    }));
    const active = wearableList.contains(document.activeElement) ? document.activeElement : null;
    const visible = new Set(wearables.map(row=>row.id));
    for (const [id,control] of wearableControls) {
      if (visible.has(id)) continue;
      control.label.remove();
      wearableControls.delete(id);
    }
    for (const [index,row] of wearables.entries()) {
      const available = row.quantity - Number(packed.has(row.id));
      const limit = row.category ? available : Math.min(available,profile?.wornItems?.[row.id] ?? 0);
      let control = wearableControls.get(row.id);
      if (!control) {
        const label = document.createElement('label');
        const caption = document.createTextNode('');
        const count = document.createElement('input');
        count.type = 'number';
        count.min = '0';
        count.step = '1';
        count.addEventListener('input', () => {
          if (!count.validity.valid) return;
          const amount = count.valueAsNumber;
          if (amount > 0) worn[row.id] = amount;
          else delete worn[row.id];
          refreshSummary();
        });
        label.append(caption,count);
        control = {label,caption,count};
        wearableControls.set(row.id,control);
      }
      const {label,caption,count} = control;
      caption.data = (ru ? 'Надето: ' : 'Worn: ') + row.name;
      count.max = String(limit);
      const value = String(worn[row.id] ?? 0);
      if (count.value !== value) count.value = value;
      count.disabled = disabled || limit === 0;
      const at = wearableList.children[index] ?? null;
      if (at !== label) wearableList.insertBefore(label,at);
    }
    if (active?.isConnected && !active.disabled && document.activeElement !== active) {
      active.focus({preventScroll:true});
    }
    equipment.hidden = !armors.length && !wearables.length;
    refreshSummary();
  }
  function renderStock() {
    for (const [slot,select] of backpack) {
      select.replaceChildren(new Option(ru ? 'Пусто' : 'Empty',''),
        ...stock.map(entry => new Option(entry.name,entry.id)));
      const selected = selections.get(slot);
      select.value = stock.some(entry => entry.id === selected) ? selected : '';
    }
    renderEquipment();
  }
  function refreshSummary() {
    const background = inputs.get('background').value;
    const current = {speed:inputs.get('speed').valueAsNumber};
    for (const [slot,item] of backpack) {
      current['slotEntry' + slot] = item.value;
      current['wound' + slot] = Number(inputs.get('wound' + slot).value);
    }
    const {speed, injuredSlots} = crowWalking(current);
    summary.textContent = [ru ? 'Лист Crows' : 'Crows sheet', background].filter(Boolean).join(' · ');
    const meter = (key, max, caption) => {
      const value = inputs.get(key).value;
      const limit = inputs.get(max).value;
      return value || limit ? caption + ' ' + (value || '—') + (limit ? '/' + limit : '') : '';
    };
    const movement = speed === null ? (ru ? 'Скорость не задана' : 'Speed unset')
      : (ru ? 'Скорость ' : 'Speed ') + speed + (injuredSlots.length
        ? (ru ? ' (раны −' : ' (wounds −') + injuredSlots.length + ')' : '');
    reason.hidden = speed === null || !injuredSlots.length;
    speedFieldLink.hidden = speed !== null;
    if (reason.hidden) speedReason.hidden = true;
    speedReason.textContent = injuredSlots.length ? (ru ? 'Раненые слоты с вещами: ' : 'Wounded slots carrying items: ')
      + injuredSlots.join(', ') : '';
    reason.setAttribute('aria-expanded',String(!speedReason.hidden));
    reason.onclick = () => {
      speedReason.hidden = !speedReason.hidden;
      reason.setAttribute('aria-expanded',String(!speedReason.hidden));
      if (speedReason.hidden) return;
      box.open = true;
      const field = inputs.get('wound' + injuredSlots[0]);
      if (field.disabled) field.parentElement.scrollIntoView({block:'nearest'});
      else field.focus();
    };
    resources.textContent = [meter('stamina','maxStamina',ru ? 'Выносливость' : 'Stamina'),
      meter('effort','maxEffort',ru ? 'Усилие' : 'Effort'), movement].filter(Boolean).join(' · ');
    const count = crowWornCount({wornItems:worn});
    const blocked = crowRestBlocked({wornItems:worn});
    restStatus.textContent = count
      ? (ru ? 'Магические предметы: ' : 'Magic items: ') + count + '/' + crowWearableLimit +
        (blocked ? (ru ? ' · Отдых недоступен' : ' · Cannot rest') : '')
      : '';
    restStatus.hidden = count === 0;
  }
  const readStock = rows => rows.filter(row => row.quantity > 0).map(({id,name,quantity,card}) =>
    ({id,name,quantity,category:card?.crowsEquipment}));
  function refreshWrittenVillage() {
    const linked = Boolean(villageSelection || visibleVillageName);
    // Keep a pending draft visible for copying if permissions change mid-edit.
    writtenVillageLabel.hidden = (linked || writtenVillage.readOnly) && !writtenVillage.value;
    writtenVillageCaption.textContent = linked
      ? (ru ? 'Запись из листа' : 'Written note')
      : (ru ? 'Деревня' : 'Village');
  }
  function setVillageName(name, readOnly = false) {
    writtenVillage.readOnly = readOnly;
    visibleVillageName = name;
    villageStatus.textContent = name ? (ru ? 'Деревня: ' : 'Village: ') + name : '';
    villageStatus.hidden = !name;
    refreshWrittenVillage();
  }
  box.addEventListener('input',refreshSummary);
  return {
    load(crow, rows, villageName, preserveView = false) {
      stock = readStock(rows);
      profile = crow;
      villageSelection = crow?.villageId ?? '';
      worn = {...crow?.wornItems};
      armorEntry = crow?.armorEntry ?? '';
      if (!preserveView) {
        box.open = false;
        speedReason.hidden = true;
      }
      selections = new Map([...backpack.keys()].map(slot => [slot,crow?.['slotEntry' + slot] ?? '']));
      for (const [key,input] of inputs) {
        const value = crow?.[key];
        if (input.type === 'checkbox') input.checked = value === 1;
        else input.value = value ?? (input.tagName === 'SELECT' ? '0' : '');
      }
      setVillageName(villageName);
      renderStock();
    },
    setVillageName,
    setVillages(choices, open) {
      const selected = villageSelection;
      const missing = selected && !choices.some(item => item.id === selected);
      village.replaceChildren(new Option(ru ? 'Без связи с картой' : 'No map link', ''),
        ...choices.map(({id,name,q,r}) => new Option(`${name} · ${q}, ${r}`, id)));
      if (missing) village.append(new Option(ru ? 'Деревня недоступна на карте' : 'Village unavailable on map', selected));
      village.value = selected;
      villageControls.hidden = !choices.length && !selected;
      const currentChoice = () => choices.find(choice => choice.id === village.value);
      const refreshLink = () => {openVillage.hidden = !open || !currentChoice();};
      village.onchange = () => {
        villageSelection = village.value;
        refreshLink();
        refreshWrittenVillage();
      };
      refreshLink();
      openVillage.onclick = () => {
        const choice = currentChoice();
        if (choice) open?.(choice);
      };
    },
    setStock(rows) {
      const next = readStock(rows);
      if (JSON.stringify(stock) === JSON.stringify(next)) return;
      stock = next;
      renderStock();
    },
    setDisabled(next) {
      disabled = next;
      speedFieldLink.disabled = disabled;
      armor.disabled = disabled;
      village.disabled = disabled;
      openVillage.disabled = disabled;
      for (const input of inputs.values()) input.disabled = disabled;
      for (const select of backpack.values()) select.disabled = disabled;
      for (const input of wearableList.querySelectorAll('input')) input.disabled = disabled || Number(input.max) === 0;
    },
    read() {
      const updated = {...profile, version:1, edition:'PT3'};
      for (const [key,input] of inputs) {
        if (input.type === 'checkbox' || input.tagName === 'SELECT') {
          const value = input.type === 'checkbox' ? Number(input.checked) : Number(input.value);
          if (value || profile?.[key] !== undefined) updated[key] = value;
        } else if (input.value === '') delete updated[key];
        else updated[key] = input.type === 'number' ? input.valueAsNumber : input.value;
      }
      for (const [slot,select] of backpack) {
        const key = 'slotEntry' + slot;
        if (select.value) updated[key] = select.value;
        else delete updated[key];
      }
      if (Object.keys(worn).length) updated.wornItems = {...worn};
      else delete updated.wornItems;
      if (armorEntry) updated.armorEntry = armorEntry;
      else delete updated.armorEntry;
      if (!villageControls.hidden) {
        if (village.value) updated.villageId = village.value;
        else delete updated.villageId;
      }
      return Object.keys(updated).length > 2 || profile ? updated : undefined;
    }
  };
}
