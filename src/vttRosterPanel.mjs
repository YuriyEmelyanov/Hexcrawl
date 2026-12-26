import {crowsPetCatalog, crowsVehicleCatalog, passengerOverload} from './crowsTransport.ts';

const labels = {
  ru:{roster:'Упряжь и груз', foot:'Пешком', unassigned:'Без назначения', active:'В отряде', base:'На базе', driver:'Управлять', passenger:'Пассажир',
    seats:'Свободных мест', unknown:'Места неизвестны', cost:'Слотов на пассажира', save:'Сохранить', add:'Добавить транспорт',
    settings:'Транспорт', costBlocked:'Для нового числа слотов не хватает места в этом транспорте.', failed:'Изменение не принято. Проверьте текущий состав и наличие места.',
    cargo:'Груз', stock:'Запас', cargoVehicle:'Транспорт для груза', unload:'Вне транспорта',
    quantity:'Количество', stack:'В стопке', stackSlots:'Слотов на стопку', slots:'сл.',
    name:'Название транспорта', rename:'Переименовать', remove:'Убрать из вылазки',
    pets:'Питомцы', petType:'Вид питомца', petName:'Имя питомца', owner:'Герой', addPet:'Добавить питомца',
    riding:'Верхом', harness:'Упряжь', noHarness:'Без упряжи', speed:'Скорость', freeSlots:'Свободных слотов',
    overloaded:'Перегруз', unloadFirst:'Сначала устраните перегруз.', needsTeam:'Нужна упряжь', stamina:'Выносливость', unavailable:'Недоступен',
    noSeat:'Свободных мест нет.', driverTaken:'Место управляющего занято.', notAvailable:'Транспорт недоступен.'},
  en:{roster:'Party cargo and harness', foot:'On foot', unassigned:'Unassigned', active:'In the party', base:'At base', driver:'Drive', passenger:'Passenger',
    seats:'Seats available', unknown:'Seats unavailable for calculation', cost:'Slots per passenger', save:'Save', add:'Add vehicle',
    settings:'Vehicles', costBlocked:'This vehicle cannot fit its passengers at the new slot cost.', failed:'Change rejected. Check the current party and available seats.',
    cargo:'Cargo', stock:'Stock', cargoVehicle:'Cargo vehicle', unload:'Outside vehicle',
    quantity:'Quantity', stack:'Units per stack', stackSlots:'Slots per stack', slots:'slots',
    name:'Vehicle name', rename:'Rename', remove:'Remove from party',
    pets:'Pets', petType:'Pet type', petName:'Pet name', owner:'Hero', addPet:'Add pet',
    riding:'Ride', harness:'Harness', noHarness:'Unhitched', speed:'Speed', freeSlots:'Free slots',
    overloaded:'Overloaded', unloadFirst:'Reduce the load before boarding.', needsTeam:'Needs a draft team', stamina:'Stamina', unavailable:'Unavailable',
    noSeat:'No seats available.', driverTaken:'The driver position is occupied.', notAvailable:'Vehicle unavailable.'}
};

function rejectedMemberMessage(action, roster, t) {
  const vehicle = roster.vehicles.find(row => row.id === action.vehicleId);
  if (!vehicle) return t.failed;
  if (vehicle.unavailable) return t.notAvailable;
  if (vehicle.overloaded) return t.unloadFirst;
  if ('draftUnits' in crowsVehicleCatalog[vehicle.type] && vehicle.speed === undefined) return t.needsTeam;
  if (action.mode === 'passenger' && vehicle.freeSeats === 0) return t.noSeat;
  if (action.mode === 'driver' && vehicle.driverOccupied) return t.driverTaken;
  return t.failed;
}

function staminaForm(name,value,maximum,t,disabled,commit) {
  const form = document.createElement('form');
  form.className = 'controls';
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.max = String(maximum);
  input.step = '1';
  input.required = true;
  input.setAttribute('aria-label',t.stamina + ' · ' + name);
  input.value = String(value);
  input.disabled = disabled;
  const save = document.createElement('button');
  save.textContent = t.stamina;
  save.disabled = disabled;
  form.onsubmit = event => {
    event.preventDefault();
    void commit(input.valueAsNumber);
  };
  form.append(input,save);
  return form;
}

function vehicleEditor(vehicle,t,disabled,submit) {
  const form = document.createElement('form');
  form.className = 'controls';
  const name = document.createElement('input');
  name.setAttribute('aria-label',t.name);
  name.maxLength = 80;
  name.value = vehicle.label;
  name.disabled = disabled;
  const rename = document.createElement('button');
  rename.type = 'submit';
  rename.disabled = disabled;
  rename.textContent = t.rename;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'secondary';
  remove.disabled = disabled;
  remove.textContent = t.remove;
  remove.onclick = () => void submit({kind:'roster-remove-vehicle',vehicleId:vehicle.id});
  form.onsubmit = event => {
    event.preventDefault();
    void submit({kind:'roster-rename-vehicle',vehicleId:vehicle.id,label:name.value});
  };
  form.append(name,rename,remove);
  return form;
}

function cargoForm(t,roster,vehicleName,petName,disabled,submit) {
  const form = document.createElement('form');
  form.className = 'controls';
  form.dataset.vttRosterCargo = '';
  const stock = document.createElement('select');
  const vehicle = document.createElement('select');
  const quantity = document.createElement('input');
  const stack = document.createElement('input');
  const slots = document.createElement('input');
  const save = document.createElement('button');
  function labeled(text,control) {
    const label = document.createElement('label');
    label.append(text,control);
    control.setAttribute('aria-label',text);
    control.disabled = disabled;
    return label;
  }
  for (const input of [quantity,stack,slots]) {
    input.type = 'number';
    input.min = '1';
    input.step = '1';
    input.required = true;
  }
  stock.append(...roster.cargoStock.map(entry => new Option(entry.name + ' · ' + entry.quantity,entry.id)));
  vehicle.append(new Option(t.unload,''),...roster.vehicles.map(entry => new Option(vehicleName(entry),entry.id)),
    ...(roster.pets ?? []).map(pet => new Option(petName(pet),'pet:'+pet.id)));
  save.type = 'submit';
  save.disabled = disabled;
  save.textContent = t.save;
  function fill() {
    const entry = roster.cargoStock.find(row => row.id === stock.value);
    const load = roster.cargo.find(row => row.entryId === stock.value);
    vehicle.value = load?.petId ? 'pet:'+load.petId : load?.vehicleId ?? '';
    quantity.value = String(Math.max(1,Math.min(load?.quantity ?? entry.quantity,entry.quantity)));
    stack.value = String(load?.stackSize ?? 1);
    slots.value = load ? String(load.slotsPerStack) : '';
  }
  form.append(labeled(t.stock,stock),labeled(t.cargoVehicle,vehicle),labeled(t.quantity,quantity),
    labeled(t.stack,stack),labeled(t.stackSlots,slots),save);
  const syncFields = () => {for (const input of [quantity,stack,slots]) input.disabled = disabled || !vehicle.value;};
  vehicle.onchange = syncFields;
  stock.onchange = () => {fill();syncFields();};
  form.onsubmit = event => {
    event.preventDefault();
    const base = {kind:'roster-set-cargo',entryId:stock.value,
      ...(vehicle.value.startsWith('pet:') ? {petId:vehicle.value.slice(4)} : {vehicleId:vehicle.value||null})};
    void submit(vehicle.value ? {...base,quantity:quantity.valueAsNumber,stackSize:stack.valueAsNumber,
      slotsPerStack:slots.valueAsNumber} : base);
  };
  fill();
  syncFields();
  return form;
}

function petPanel(t,roster,cards,language,petName,vehicleName,disabled,submit,draft) {
  const panel = document.createElement('div');
  const master = roster.passengerSlots !== undefined;
  const suitable = roster.vehicles.filter(vehicle => 'draftUnits' in crowsVehicleCatalog[vehicle.type]);
  for (const pet of roster.pets ?? []) {
    const row = document.createElement('div');
    const text = document.createElement('p');
    text.textContent = petName(pet) + ' · ' + t.freeSlots + ' ' + pet.freeSlots;
    row.append(text);
    if (master) row.append(staminaForm(petName(pet),pet.stamina,crowsPetCatalog[pet.type].stamina,t,disabled,
      stamina => submit({kind:'roster-set-pet-stamina',petId:pet.id,stamina})));
    if (master && 'draftSlots' in crowsPetCatalog[pet.type] && (suitable.length || pet.vehicleId)) {
      const harness = document.createElement('select');
      harness.setAttribute('aria-label',t.harness + ' · ' + petName(pet));
      harness.disabled = disabled;
      harness.append(new Option(t.noHarness,''),...suitable.map(vehicle => new Option(vehicleName(vehicle),vehicle.id)));
      harness.value = pet.vehicleId ?? '';
      harness.onchange = () => {
        const vehicleId = harness.value || null;
        harness.value = pet.vehicleId ?? '';
        void submit({kind:'roster-set-harness',petId:pet.id,vehicleId});
      };
      row.append(harness);
    }
    panel.append(row);
  }
  if (!cards.length) return panel;
  const form = document.createElement('form');
  form.className = 'controls';
  const owner = document.createElement('select');
  const type = document.createElement('select');
  const name = document.createElement('input');
  const add = document.createElement('button');
  owner.setAttribute('aria-label',t.owner);
  type.setAttribute('aria-label',t.petType);
  name.setAttribute('aria-label',t.petName);
  name.placeholder = t.petName;
  name.maxLength = 80;
  owner.append(...cards.map(card => new Option(card.name,card.id)));
  for(const ordinary of [true,false]){
    const group=document.createElement('optgroup');group.label=ordinary?(language==='ru'?'Обычные питомцы':'Ordinary pets'):(language==='ru'?'Верховые и вьючные животные':'Mounts and pack animals');
    group.append(...Object.entries(crowsPetCatalog).filter(([,pet])=>Boolean(pet.ordinary)===ordinary).map(([id,pet])=>new Option(pet.name[language],id)));
    type.append(group);
  }
  add.textContent = t.addPet;
  if(cards.some(card=>card.id===draft.owner))owner.value=draft.owner;
  if(Object.hasOwn(crowsPetCatalog,draft.type))type.value=draft.type;
  name.value=draft.name??'';
  owner.onchange=()=>{draft.owner=owner.value;};
  type.onchange=()=>{draft.type=type.value;};
  name.oninput=()=>{draft.name=name.value;};
  for (const control of [owner,type,name,add]) control.disabled = disabled;
  form.onsubmit = event => {
    event.preventDefault();
    void submit({kind:'roster-add-pet',heroId:owner.value,petType:type.value,label:name.value});
  };
  form.append(owner,type,name,add);
  panel.append(form);
  return panel;
}

export function createRosterPanel(toggleHost, host, send, language) {
  const t = labels[language] ?? labels.ru;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'secondary';
  toggle.setAttribute('aria-expanded','false');
  toggle.dataset.vttRosterToggle = '';
  toggleHost.append(toggle);
  const fields = document.createElement('div');
  fields.className = 'vtt-roster-fields';
  const error = document.createElement('small');
  error.role = 'alert';
  host.className = 'control-block';
  host.dataset.vttRoster = '';
  host.append(fields,error);
  let current;
  let open = false;
  let working = false;
  let rejected;
  let signature;
  let pending;
  let settingsOpen = false;
  let cargoOpen = false;
  let petsOpen = false;
  const petDraft={};

  function setOpen(value) {
    open = value;
    toggle.setAttribute('aria-expanded',String(open));
    host.hidden = !open || !current;
  }
  toggle.onclick = () => setOpen(!open);
  host.addEventListener('keydown',event => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
      toggle.focus();
    }
  });

  async function submit(action) {
    if (!current || current.disabled || working) return;
    const key = JSON.stringify(action);
    const requestId = pending?.key === key ? pending.id : crypto.randomUUID();
    pending = {key,id:requestId};
    working = true;
    rejected = undefined;
    render();
    try {
      if (await send({...action,requestId})) {
        pending = undefined;
        if(action.kind==='roster-add-pet'&&petDraft.name===action.label)delete petDraft.name;
      }
      else rejected = action;
    } catch {
      rejected = action;
    } finally {
      working = false;
      render();
      if (open && current && action.kind === 'roster-set-member') {
        [...fields.querySelectorAll('[data-roster-hero]')].find(select => select.dataset.rosterHero === action.heroId)?.focus();
      }
    }
  }

  function render() {
    toggle.hidden = !current;
    setOpen(open);
    const projectedRoster = current?.roster;
    const costBlocked = rejected?.kind === 'roster-set-passenger-slots' ? projectedRoster?.vehicles.filter(vehicle => {
      const slots = crowsVehicleCatalog[vehicle.type].slots;
      const before = passengerOverload(slots,vehicle.cargoSlots,projectedRoster.passengerSlots,vehicle.passengers);
      const after = passengerOverload(slots,vehicle.cargoSlots,rejected.passengerSlots,vehicle.passengers);
      return before !== undefined && after !== undefined && after > before;
    }) : undefined;
    const vehicleName = vehicle => vehicle.label || crowsVehicleCatalog[vehicle.type].name[language];
    error.textContent = costBlocked?.length ? t.costBlocked + ' ' + costBlocked.map(vehicleName).join(', ')
      : current && rejected && rejected.kind !== 'roster-set-member' ? t.failed : '';
    error.hidden = !error.textContent;
    if (!current) {
      fields.replaceChildren();
      signature = undefined;
      return;
    }
    const {roster,cards,disabled,partyHeroes=[]} = current;
    const isBusy = disabled || working;
    toggle.textContent = t.roster;
    const next = JSON.stringify([roster,cards,isBusy,rejected,partyHeroes.map(({id,away})=>[id,away])]);
    if (signature === next) return;
    signature = next;
    const petName = pet => pet.label || crowsPetCatalog[pet.type].name[language];
    fields.replaceChildren();
    for (const card of cards) {
      const row = document.createElement('div');
      row.className = 'vtt-roster-member';
      const name = document.createElement('span');
      name.textContent = card.name;
      const select = document.createElement('select');
      const currentMember = roster.members.find(member => member.heroId === card.id);
      const membership=partyHeroes.find(hero=>hero.id===card.id);
      const onFoot=membership?.away===false;
      select.disabled = isBusy;
      select.dataset.rosterHero = card.id;
      select.setAttribute('aria-label',card.name);
      select.append(new Option(t.foot,'foot'), new Option(t.unassigned,'unassigned'));
      for (const vehicle of roster.vehicles) {
        const name = vehicleName(vehicle);
        select.append(new Option(name+' · '+t.driver, 'driver:'+vehicle.id),
          new Option(name+' · '+t.passenger, 'passenger:'+vehicle.id));
      }
      for (const pet of roster.pets ?? []) {
        if (pet.heroId === card.id && (pet.mountable || currentMember?.petId === pet.id)) {
          select.append(new Option(t.riding+' · '+petName(pet),'mount:'+pet.id));
        }
      }
      const target = currentMember?.vehicleId ?? currentMember?.petId;
      const accepted = target ? currentMember.mode + ':' + target : currentMember?.mode ?? (onFoot?'foot':'unassigned');
      select.value = accepted;
      select.onchange = () => {
        const [mode,targetId] = select.value.split(':');
        select.value = accepted;
        void submit({kind:'roster-set-member',heroId:card.id,mode:mode||null,
          ...(targetId && (mode === 'mount' ? {petId:targetId} : {vehicleId:targetId}))});
      };
      row.append(name);
      if(membership){
        const status=document.createElement('small');
        status.dataset.partyMembership=onFoot?'active':'base';
        status.textContent=onFoot?t.active:t.base;name.append(document.createElement('br'),status);
      }
      row.append(select);
      if (currentMember?.speed !== undefined) {
        const speed = document.createElement('small');
        speed.textContent = t.speed + ' ' + currentMember.speed;
        row.append(speed);
      }
      if (rejected?.kind === 'roster-set-member' && rejected.heroId === card.id) {
        const error = document.createElement('small');
        error.role = 'alert';
        error.id = 'vtt-roster-rejected-' + card.id;
        error.textContent = rejectedMemberMessage(rejected,roster,t);
        select.setAttribute('aria-describedby',error.id);
        row.append(error);
      }
      fields.append(row);
    }
    for (const vehicle of roster.vehicles) {
      const info = document.createElement('div');
      info.textContent = vehicleName(vehicle)+' · '+(vehicle.freeSeats === undefined ? t.unknown : t.seats+' '+vehicle.freeSeats);
      if (vehicle.cargoSlots !== undefined) info.textContent += ' · '+t.cargo+' '+vehicle.cargoSlots+' '+t.slots;
      if (vehicle.overloaded) {
        info.textContent += ' · '+t.overloaded+(vehicle.overloadSlots === undefined ? '' : ' '+vehicle.overloadSlots+' '+t.slots);
      }
      if (vehicle.unavailable) info.textContent += ' · '+t.unavailable;
      else if (vehicle.speed !== undefined) info.textContent += ' · '+t.speed+' '+vehicle.speed;
      else if ('draftUnits' in crowsVehicleCatalog[vehicle.type]) info.textContent += ' · '+t.needsTeam;
      fields.append(info);
    }
    if (cards.length) {
      const pets = document.createElement('details');
      pets.open = petsOpen;
      pets.ontoggle = () => {petsOpen = pets.open;};
      const heading = document.createElement('summary');
      heading.textContent = t.pets;
      pets.append(heading,petPanel(t,roster,cards,language,petName,vehicleName,isBusy,submit,petDraft));
      fields.append(pets);
    }
    if ((roster.vehicles.length || roster.pets?.length) && roster.cargoStock.length) {
      const settings = document.createElement('details');
      settings.open = cargoOpen;
      settings.ontoggle = () => {cargoOpen = settings.open;};
      const heading = document.createElement('summary');
      heading.textContent = t.cargo;
      settings.append(heading,cargoForm(t,roster,vehicleName,petName,isBusy,submit));
      fields.append(settings);
    }
    if (roster.passengerSlots === undefined) return;
    const settings = document.createElement('details');
    settings.open = settingsOpen;
    settings.ontoggle = () => {settingsOpen = settings.open;};
    const heading = document.createElement('summary');
    heading.textContent = t.settings;
    const costForm = document.createElement('form');
    costForm.className = 'controls';
    const label = document.createElement('label');
    const cost = document.createElement('input');
    cost.type = 'number';
    cost.min = '1';
    cost.required = true;
    cost.value = String(roster.passengerSlots);
    cost.disabled = isBusy;
    const save = document.createElement('button');
    save.type = 'submit';
    save.disabled = isBusy;
    save.textContent = t.save;
    label.append(t.cost,cost);
    costForm.append(label,save);
    costForm.onsubmit = event => {
      event.preventDefault();
      void submit({kind:'roster-set-passenger-slots',passengerSlots:cost.valueAsNumber});
    };
    const vehicleForm = document.createElement('form');
    vehicleForm.className = 'controls';
    const types = document.createElement('select');
    types.setAttribute('aria-label',t.settings);
    types.disabled = isBusy;
    types.append(...Object.entries(crowsVehicleCatalog).map(([id,value]) => new Option(value.name[language],id)));
    const add = document.createElement('button');
    add.type = 'submit';
    add.disabled = isBusy;
    add.textContent = t.add;
    vehicleForm.append(types,add);
    vehicleForm.onsubmit = event => {
      event.preventDefault();
      void submit({kind:'roster-add-vehicle',vehicleType:types.value});
    };
    settings.append(heading,costForm,vehicleForm);
    for (const vehicle of roster.vehicles) {
      const group = document.createElement('fieldset');
      const name = document.createElement('legend');
      name.textContent = vehicleName(vehicle);
      group.append(name,vehicleEditor(vehicle,t,isBusy,submit),staminaForm(vehicleName(vehicle),
        vehicle.stamina ?? crowsVehicleCatalog[vehicle.type].stamina,crowsVehicleCatalog[vehicle.type].stamina,t,isBusy,
        stamina => submit({kind:'roster-set-vehicle-stamina',vehicleId:vehicle.id,stamina})));
      if (costBlocked?.includes(vehicle)) {
        const warning = document.createElement('small');
        warning.textContent = t.costBlocked;
        group.append(warning);
      }
      settings.append(group);
    }
    fields.append(settings);
  }

  render();
  return {
    update(model) {
      current = model;
      if (!current) {
        rejected = undefined;
        pending = undefined;
        open = false;
      }
      render();
    },
    dispose() {
      toggle.remove();
      host.replaceChildren();
    }
  };
}
