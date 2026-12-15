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

export function createCrowSheet(host, ru) {
  const box = document.createElement('details');
  const summary = document.createElement('summary');
  const source = document.createElement('a');
  const inputs = new Map();
  const backpack = new Map();
  let stock = [];
  let selections = new Map();
  let worn = {};
  let armorEntry = '';
  let disabled = false;
  source.href = 'https://www.patreon.com/mcdm/posts/crows-public-3-172281213';
  source.target = '_blank';
  source.rel = 'noreferrer';
  source.textContent = ru ? 'Crows PT3 · бета-тест · MCDM' : 'Crows PT3 · beta test · MCDM';
  box.append(summary);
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
    box.append(label);
    inputs.set(key,input);
  }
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
  const restStatus = document.createElement('p');
  restStatus.dataset.crowRestStatus = '';
  restStatus.setAttribute('role','status');
  equipment.append(equipmentTitle,armorLabel,wearableList);
  box.append(states,wounds,equipment);
  host.replaceChildren(box, restStatus, source);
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
    wearableList.replaceChildren(...wearables.map(row => {
      const available = row.quantity - Number(packed.has(row.id));
      const limit = row.category ? available : Math.min(available,profile?.wornItems?.[row.id] ?? 0);
      const label = document.createElement('label');
      const count = document.createElement('input');
      count.type = 'number';
      count.min = '0';
      count.max = String(limit);
      count.step = '1';
      count.value = String(worn[row.id] ?? 0);
      count.disabled = disabled || limit === 0;
      count.addEventListener('input', () => {
        if (!count.validity.valid) return;
        const amount = count.valueAsNumber;
        if (amount > 0) worn[row.id] = amount;
        else delete worn[row.id];
        refreshSummary();
      });
      label.append((ru ? 'Надето: ' : 'Worn: ') + row.name,count);
      return label;
    }));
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
    const {speed} = crowWalking(current);
    summary.textContent = [ru ? 'Лист Crows' : 'Crows sheet', background,
      speed === null ? '' : (ru ? 'Скорость ' : 'Speed ') + speed].filter(Boolean).join(' · ');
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
  box.addEventListener('input',refreshSummary);
  return {
    load(crow, rows) {
      stock = readStock(rows);
      profile = crow;
      worn = {...crow?.wornItems};
      armorEntry = crow?.armorEntry ?? '';
      box.open = false;
      selections = new Map([...backpack.keys()].map(slot => [slot,crow?.['slotEntry' + slot] ?? '']));
      for (const [key,input] of inputs) {
        const value = crow?.[key];
        if (input.type === 'checkbox') input.checked = value === 1;
        else input.value = value ?? (input.tagName === 'SELECT' ? '0' : '');
      }
      renderStock();
    },
    setStock(rows) {
      const next = readStock(rows);
      if (JSON.stringify(stock) === JSON.stringify(next)) return;
      stock = next;
      renderStock();
    },
    setDisabled(next) {
      disabled = next;
      armor.disabled = disabled;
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
      return Object.keys(updated).length > 2 || profile ? updated : undefined;
    }
  };
}
