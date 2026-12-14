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
    wounds.append(label);
    inputs.set('wound' + slot, select);
  }
  box.append(states,wounds);
  host.replaceChildren(box, source);
  let profile;
  function refreshSummary() {
    const background = inputs.get('background').value;
    const speed = inputs.get('speed').value;
    summary.textContent = [ru ? 'Лист Crows' : 'Crows sheet', background,
      speed && (ru ? 'Скорость ' : 'Speed ') + speed].filter(Boolean).join(' · ');
  }
  box.addEventListener('input',refreshSummary);
  return {
    load(crow) {
      profile = crow;
      box.open = false;
      for (const [key,input] of inputs) {
        const value = crow?.[key];
        if (input.type === 'checkbox') input.checked = value === 1;
        else input.value = value ?? (input.tagName === 'SELECT' ? '0' : '');
      }
      refreshSummary();
    },
    setDisabled(disabled) {
      for (const input of inputs.values()) input.disabled = disabled;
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
      return Object.keys(updated).length > 2 || profile ? updated : undefined;
    }
  };
}
