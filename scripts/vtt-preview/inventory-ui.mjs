const labels = {
  ru: {shared:'Общие запасы', inventory:'Инвентарь', add:'Добавить', transfer:'Передать', spend:'Списать',
    link:'Связать с карточкой', card:'Карточка предмета', noCard:'Без карточки', name:'Название', quantity:'Количество',
    recipient:'Получатель', choose:'Выберите получателя', save:'Сохранить', cancel:'Отмена', empty:'Пусто',
    failure:'Изменение не сохранено. Сверьте остаток и подключение.'},
  en: {shared:'Shared supplies', inventory:'Inventory', add:'Add', transfer:'Transfer', spend:'Spend',
    link:'Link item card', card:'Item card', noCard:'No card', name:'Name', quantity:'Quantity',
    recipient:'Recipient', choose:'Choose a recipient', save:'Save', cancel:'Cancel', empty:'Empty',
    failure:'Unable to save the change. Check the current quantity and connection.'}
};

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  if (className) element.className = className;
  return element;
}

function button(name, select, disabled) {
  const element = node('button', name, 'secondary');
  element.type = 'button';
  element.disabled = disabled;
  element.addEventListener('click', select);
  return element;
}

function field(name, input) {
  const label = node('label', name);
  label.append(input);
  return label;
}

export function createInventoryPanel(host, submit) {
  let model;
  let fingerprint;
  let draft;
  let pending = false;
  let failed = false;

  function choose(kind, holder, entry) {
    draft = {kind, holder, entryId:entry?.id, name:'', quantity:'1', recipient:'', cardId:entry?.cardId ?? ''};
    failed = false;
    render();
    host.querySelector('form input, form select')?.focus();
  }

  function edit(key, value) {
    if (draft[key] === value) return;
    draft[key] = value;
    draft.requestId = undefined;
  }

  function formFor(t, row, destinations, disabled) {
    const form = node('form', undefined, 'vtt-hero-card vtt-inventory__form');
    form.dataset.inventoryAction = draft.kind;
    if (row) form.append(node('strong', row.name));
    if (draft.kind === 'inventory-add') {
      const input = node('input');
      input.required = true;
      input.maxLength = 80;
      input.value = draft.name;
      input.disabled = disabled;
      input.addEventListener('input', () => edit('name', input.value));
      form.append(field(t.name, input));
    }
    if (draft.kind === 'inventory-link') {
      const linked = node('select');
      linked.disabled = disabled;
      linked.append(new Option(t.noCard, ''), ...model.links.map(card => new Option(card.title, card.id)));
      linked.value = draft.cardId;
      linked.addEventListener('change', () => edit('cardId', linked.value));
      form.append(field(t.card, linked));
    } else {
      const quantity = node('input');
      quantity.type = 'number';
      quantity.required = true;
      quantity.min = '1';
      quantity.step = '1';
      if (row) quantity.max = String(row.quantity);
      quantity.value = draft.quantity;
      quantity.disabled = disabled;
      quantity.addEventListener('input', () => edit('quantity', quantity.value));
      form.append(field(t.quantity, quantity));
    }
    if (draft.kind === 'inventory-transfer') {
      const recipient = node('select');
      recipient.required = true;
      recipient.disabled = disabled;
      recipient.append(new Option(t.choose, ''), ...destinations.map(target => new Option(target.name, target.id)));
      recipient.value = draft.recipient;
      recipient.addEventListener('change', () => edit('recipient', recipient.value));
      form.append(field(t.recipient, recipient));
    }

    const controls = node('div', undefined, 'controls');
    const save = node('button', t.save);
    save.type = 'submit';
    save.disabled = disabled;
    controls.append(save, button(t.cancel, () => {draft = undefined; failed = false; render();}, disabled));
    form.append(controls);
    if (failed) {
      const message = node('small', t.failure);
      message.setAttribute('role', 'alert');
      form.append(message);
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (model.disabled || pending || !form.reportValidity()) return;
      const selected = draft;
      const {kind, entryId, holder} = selected;
      const quantity = Number(selected.quantity);
      const name = selected.name.trim();
      if (kind !== 'inventory-link' && (!Number.isSafeInteger(quantity) || quantity <= 0)) return;
      if (kind === 'inventory-add' && !name) return;
      if (kind === 'inventory-transfer' && !destinations.some(target => target.id === selected.recipient)) return;
      selected.requestId ??= crypto.randomUUID();
      const request = {kind, requestId:selected.requestId, revision:model.revision};
      const action = kind === 'inventory-add' ? {...request, holder, name, quantity}
        : kind === 'inventory-link' ? {...request, entryId, cardId:selected.cardId || null}
        : {...request, entryId, quantity, ...(kind === 'inventory-transfer' && {holder:selected.recipient})};
      pending = true;
      failed = false;
      render();
      let success = false;
      try {
        success = Boolean(await submit(action));
      } catch {
        // Keep the input and operation ID available for a retry.
      } finally {
        if (draft === selected) {
          if (success) draft = undefined;
          else failed = true;
        }
        pending = false;
        render();
      }
    });
    return form;
  }

  function section(holder, title, t) {
    const panel = node('section', undefined, 'vtt-hero-card vtt-inventory');
    panel.dataset.inventoryHolder = holder;
    panel.append(node('strong', title));
    const disabled = pending || model.disabled;
    const rows = model.rows.filter(row => row.holder === holder);
    const destinations = [{id:'shared', name:t.shared}, ...model.recipients].filter(target => target.id !== holder);
    if (!rows.length) panel.append(node('span', t.empty));
    for (const row of rows) {
      const item = node('div', undefined, 'vtt-inventory__row');
      item.dataset.inventoryEntry = row.id;
      item.append(node('span', row.name), node('strong', String(row.quantity), 'vtt-inventory__quantity'));
      if (row.card) {
        const details = node('details', undefined, 'vtt-inventory__card');
        details.append(node('summary', row.card.title), node('p', row.card.text));
        item.append(details);
      }
      const controls = node('div', undefined, 'controls');
      controls.append(
        button(t.transfer, () => choose('inventory-transfer', holder, row), disabled || !row.quantity || !destinations.length),
        button(t.spend, () => choose('inventory-spend', holder, row), disabled || !row.quantity)
      );
      if (model.links) controls.append(button(t.link, () => choose('inventory-link', holder, row), disabled));
      if (model.pin && holder !== 'shared' && holder === model.hero?.id) {
        const label = model.language === 'en' ? 'Pin to map' : 'Закрепить на карте';
        const pin = button('📌',()=>model.pin(holder,row.id),disabled);
        pin.title = label;
        pin.setAttribute('aria-label',`${label}: ${row.name}`);
        controls.append(pin);
      }
      item.append(controls);
      if (draft?.holder === holder && draft.entryId === row.id) item.append(formFor(t, row, destinations, disabled));
      panel.append(item);
    }
    const actions = node('div', undefined, 'controls');
    actions.append(button(t.add, () => choose('inventory-add', holder), disabled));
    panel.append(actions);
    if (draft?.holder === holder && draft.kind === 'inventory-add') panel.append(formFor(t, undefined, destinations, disabled));
    return panel;
  }

  function render() {
    if (!model?.enabled) {
      host.replaceChildren();
      return;
    }
    const t = labels[model.language] ?? labels.ru;
    const hero = model.hero;
    const visible = hero ? [section(hero.id, t.inventory + ' · ' + hero.name + (hero.alias ? ' (' + hero.alias + ')' : ''), t)] : [];
    host.replaceChildren(...visible, section('shared', t.shared, t));
  }

  return {
    update(next) {
      const {revision, ...visible} = next;
      model = next;
      const signature = JSON.stringify(visible);
      if (signature === fingerprint) return;
      fingerprint = signature;
      if (draft && (!next.enabled || (draft.holder !== 'shared' && draft.holder !== next.hero?.id) ||
          (draft.entryId && !next.rows.some(row => row.holder === draft.holder && row.id === draft.entryId)))) {
        draft = undefined;
        failed = false;
      }
      render();
    }
  };
}
