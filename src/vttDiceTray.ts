import {parseChatDice} from './vttDice.ts';

const sidesByButton = [4, 6, 8, 10, 12, 20, 100];
const maxModifier = 99;
type KeepMode = '' | 'kh' | 'kl';

export type DiceSelection = {counts: Map<number, number>; modifier: number; keep: string};
type TrayOptions = {
  selection?: DiceSelection;
  language: string;
  onRoll: (formula: string) => unknown;
};

export type VttDiceTray = HTMLElement & {snapshot: () => DiceSelection; setRollAvailable: (available: boolean) => void; setLanguage: (language: 'ru'|'en') => void};

const translations = {
  ru: {
    tray: 'Кубики', add: 'Добавить', remove: 'Убрать', formula: 'Формула броска',
    modifier: 'Модификатор', subtract: 'Уменьшить модификатор', increase: 'Увеличить модификатор',
    keep: 'Какие кубики учитывать', sum: 'Сумма', highest: 'Высший', lowest: 'Низший',
    keepTitle: 'Высший или низший кубик каждого вида', reset: 'Сбросить', roll: 'Бросить',
    failed: 'Бросок не отправлен'
  },
  en: {
    tray: 'Dice', add: 'Add', remove: 'Remove', formula: 'Roll formula',
    modifier: 'Modifier', subtract: 'Decrease modifier', increase: 'Increase modifier',
    keep: 'Dice to keep', sum: 'Sum', highest: 'Highest', lowest: 'Lowest',
    keepTitle: 'Keep the highest or lowest die of each type', reset: 'Reset', roll: 'Roll',
    failed: 'Roll could not be sent'
  }
};

/** Mount in either VTT role. The host can insert audience controls in [data-vtt-dice-controls]. */
export function createVttDiceTray({language, onRoll, selection: initial}: TrayOptions): VttDiceTray {
  let labels = translations[language === 'ru' ? 'ru' : 'en'];
  const counts = new Map<number, number>(initial?.counts);
  let modifier = initial?.modifier ?? 0;
  let available = true;
  let sending = false;

  const tray = document.createElement('section');
  tray.className = 'vtt-dice-tray';
  tray.setAttribute('aria-label', labels.tray);
  const dice = document.createElement('div');
  dice.className = 'vtt-dice-tray__dice';
  const selection = document.createElement('div');
  selection.className = 'vtt-dice-tray__selection';
  const settings = document.createElement('div');
  settings.className = 'vtt-dice-tray__settings';
  const controls = document.createElement('div');
  controls.className = 'vtt-dice-tray__controls';
  controls.setAttribute('data-vtt-dice-controls', '');
  const actions = document.createElement('div');
  actions.className = 'vtt-dice-tray__actions';

  const button = (label: string, action: () => void, description?: string) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    if (description) {
      element.setAttribute('aria-label', description);
      element.title = description;
    }
    element.addEventListener('click', action);
    return element;
  };

  const diceControls = sidesByButton.map(sides => {
    const count = document.createElement('span');
    count.className = 'vtt-dice-tray__count';
    count.setAttribute('aria-hidden', 'true');
    const kind = `d${sides}`;
    const add = button(kind, () => changeCount(sides, 1), `${labels.add} ${kind}`);
    add.dataset.die = String(sides);
    add.append(count);
    const remove = button(`−${kind}`, () => {
      changeCount(sides, -1);
      if (remove.hidden) add.focus();
    }, `${labels.remove} ${kind}`);
    dice.append(add);
    selection.append(remove);
    return {sides, kind, add, count, remove};
  });

  const keep = document.createElement('select');
  keep.setAttribute('aria-label', labels.keep);
  keep.title = labels.keepTitle;
  keep.add(new Option(labels.sum, ''));
  keep.add(new Option(labels.highest, 'kh'));
  keep.add(new Option(labels.lowest, 'kl'));
  keep.addEventListener('change', render);
  const modifierGroup = document.createElement('div');
  modifierGroup.className = 'vtt-dice-tray__modifier';
  modifierGroup.setAttribute('role', 'group');
  modifierGroup.setAttribute('aria-label', labels.modifier);
  const modifierValue = document.createElement('output');
  const decrease = button('−', () => changeModifier(-1), labels.subtract);
  const increase = button('+', () => changeModifier(1), labels.increase);
  modifierGroup.append(decrease, modifierValue, increase);
  settings.append(keep, modifierGroup, controls);

  const preview = document.createElement('output');
  preview.setAttribute('aria-label', labels.formula);
  const reset = button('↺', () => {
    counts.clear();
    modifier = 0;
    keep.value = '';
    status.textContent = '';
    render();
    diceControls[0].add.focus();
  }, labels.reset);
  const roll = button(labels.roll, async () => {
    const value = parsedFormula();
    if (!value || sending || !available) return;
    if (document.activeElement === roll) {
      tray.tabIndex = -1;
      tray.focus({preventScroll:true});
    }
    sending = true;
    status.textContent = '';
    render();
    try {
      await onRoll(value.formula);
    } catch {
      status.textContent = labels.failed;
    } finally {
      sending = false;
      render();
      if (document.activeElement === tray && !roll.disabled) roll.focus({preventScroll:true});
    }
  });
  roll.setAttribute('data-vtt-dice-submit', '');
  actions.append(preview, reset, roll);

  const status = document.createElement('div');
  status.className = 'vtt-dice-tray__status';
  status.setAttribute('role', 'status');
  if (initial) keep.value = initial.keep;
  tray.append(dice, selection, settings, actions, status);
  render();

  return Object.assign(tray, {
    snapshot: () => ({counts: new Map(counts), modifier, keep: keep.value}),
    setRollAvailable(next: boolean) {
      available = next;
      render();
    },
    setLanguage(next: 'ru'|'en') {
      const wasFailed = status.textContent === labels.failed;
      labels = translations[next];
      tray.setAttribute('aria-label', labels.tray);
      const describe = (element: HTMLElement, label: string) => {
        element.setAttribute('aria-label',label);
        element.title = label;
      };
      for (const {kind,add,remove} of diceControls) {
        describe(add,`${labels.add} ${kind}`);
        describe(remove,`${labels.remove} ${kind}`);
      }
      keep.setAttribute('aria-label',labels.keep);
      keep.title = labels.keepTitle;
      [labels.sum,labels.highest,labels.lowest].forEach((label,index) => {keep.options[index].text = label;});
      modifierGroup.setAttribute('aria-label',labels.modifier);
      preview.setAttribute('aria-label',labels.formula);
      describe(decrease,labels.subtract);
      describe(increase,labels.increase);
      describe(reset,labels.reset);
      roll.textContent = labels.roll;
      if (wasFailed) status.textContent = labels.failed;
      render();
    }
  });

  function parsedFormula(extraDie?: number) {
    const mode = keep.value as KeepMode;
    const terms = sidesByButton.flatMap(sides => {
      const count = (counts.get(sides) ?? 0) + Number(extraDie === sides);
      return count ? [`${count}d${sides}${mode && count > 1 ? `${mode}1` : ''}`] : [];
    });
    return parseChatDice(terms.join('+') + (modifier > 0 ? `+${modifier}` : modifier || ''));
  }

  function render() {
    for (const {sides, kind, add, count, remove} of diceControls) {
      const amount = counts.get(sides) ?? 0;
      const label = `${labels.add} ${kind}${amount ? ` (${amount})` : ''}`;
      if (add.getAttribute('aria-label') !== label) add.setAttribute('aria-label', label);
      count.textContent = amount ? String(amount) : '';
      add.classList.toggle('is-selected', amount > 0);
      add.disabled = !parsedFormula(sides);
      remove.hidden = !amount;
    }
    selection.hidden = counts.size === 0;
    modifierValue.value = modifier > 0 ? `+${modifier}` : String(modifier);
    decrease.disabled = modifier <= -maxModifier;
    increase.disabled = modifier >= maxModifier;
    const value = parsedFormula();
    preview.value = value?.formula ?? '';
    reset.disabled = !counts.size && !modifier && !keep.value;
    roll.disabled = !value || sending || !available;
  }

  function changeCount(sides: number, step: 1 | -1) {
    const next = (counts.get(sides) ?? 0) + step;
    if (step === 1 && !parsedFormula(sides)) return;
    if (next > 0) counts.set(sides, next);
    else counts.delete(sides);
    render();
  }

  function changeModifier(step: 1 | -1) {
    modifier = Math.min(maxModifier, Math.max(-maxModifier, modifier + step));
    render();
  }
}
