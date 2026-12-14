import {crowsVehicleCatalog} from './crowsTransport.ts';

const labels = {
  ru:{roster:'Состав', foot:'Пешком', unassigned:'Без назначения', outside:'Вне вылазки', driver:'Управлять', passenger:'Пассажир',
    seats:'Свободных мест', unknown:'Места неизвестны', cost:'Слотов на пассажира', save:'Сохранить', add:'Добавить транспорт',
    settings:'Транспорт', failed:'Изменение не принято. Проверьте текущий состав и наличие места.'},
  en:{roster:'Party', foot:'On foot', unassigned:'Unassigned', outside:'Outside party', driver:'Drive', passenger:'Passenger',
    seats:'Seats available', unknown:'Seats unavailable for calculation', cost:'Slots per passenger', save:'Save', add:'Add vehicle',
    settings:'Vehicles', failed:'Change rejected. Check the current party and available seats.'}
};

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
  let failed = false;
  let signature;
  let pending;
  let settingsOpen = false;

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
    failed = false;
    render();
    try {
      if (await send({...action,requestId})) pending = undefined;
      else failed = true;
    } catch {
      failed = true;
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
    error.textContent = current && failed ? t.failed : '';
    if (!current) {
      fields.replaceChildren();
      signature = undefined;
      return;
    }
    const {roster,cards,disabled} = current;
    const isBusy = disabled || working;
    toggle.textContent = [t.roster, roster.members.length].join(' · ');
    const next = JSON.stringify([roster,cards,isBusy]);
    if (signature === next) return;
    signature = next;
    const vehicleName = vehicle => vehicle.label || crowsVehicleCatalog[vehicle.type].name[language];
    fields.replaceChildren();
    for (const card of cards) {
      const row = document.createElement('label');
      row.className = 'vtt-roster-member';
      const select = document.createElement('select');
      const currentMember = roster.members.find(member => member.heroId === card.id);
      select.disabled = isBusy;
      select.dataset.rosterHero = card.id;
      select.setAttribute('aria-label',card.name);
      select.append(new Option(t.outside,''), new Option(t.foot,'foot'), new Option(t.unassigned,'unassigned'));
      for (const vehicle of roster.vehicles) {
        const name = vehicleName(vehicle);
        select.append(new Option(name+' · '+t.driver, 'driver:'+vehicle.id),
          new Option(name+' · '+t.passenger, 'passenger:'+vehicle.id));
      }
      const accepted = currentMember?.vehicleId ? currentMember.mode + ':' + currentMember.vehicleId : currentMember?.mode ?? '';
      select.value = accepted;
      select.onchange = () => {
        const [mode,vehicleId] = select.value.split(':');
        select.value = accepted;
        void submit({kind:'roster-set-member',heroId:card.id,mode:mode||null,...(vehicleId && {vehicleId})});
      };
      row.append(card.name, select);
      fields.append(row);
    }
    for (const vehicle of roster.vehicles) {
      const info = document.createElement('div');
      info.textContent = vehicleName(vehicle)+' · '+(vehicle.freeSeats === undefined ? t.unknown : t.seats+' '+vehicle.freeSeats);
      fields.append(info);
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
    fields.append(settings);
  }

  render();
  return {
    update(model) {
      current = model;
      if (!current) {
        failed = false;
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
