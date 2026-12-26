import {crowManualFormula,type CrowManualCheck} from '../scripts/vtt-preview/crow-manual-check.mjs';
import {parseChatDice} from './vttDice.ts';

const sidesByButton = [4, 6, 8, 10, 12, 20, 100];
const maxModifier = 99;
type KeepMode = '' | 'kh' | 'kl';

export type DiceSelection = {counts: Map<number, number>; modifier: number; keep: string};
type TrayOptions = {
  selection?: DiceSelection;
  language: string;
  onRoll: (formula: string, crowTest?:CrowManualCheck) => unknown;
};

export type VttDiceTray = HTMLElement & {snapshot: () => DiceSelection; formula:()=>string|undefined; setRollAvailable: (available: boolean) => void; setLanguage: (language: 'ru'|'en') => void};

const translations = {
  ru: {
    tray: 'Кубики', add: 'Добавить', remove: 'Убрать', formula: 'Формула броска',
    modifier: 'Модификатор', subtract: 'Уменьшить модификатор', increase: 'Увеличить модификатор',
    keep: 'Какие кубики учитывать', sum: 'Сумма', highest: 'Большее', lowest: 'Меньшее',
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
  const crows = document.createElement('div');
  crows.className='vtt-dice-tray__crows';
  crows.setAttribute('role','group');
  crows.setAttribute('aria-label',language==='ru'?'Проверка Crows 2d10':'Crows 2d10 check');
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

  let keepMode: KeepMode = initial?.keep === 'kh' || initial?.keep === 'kl' ? initial.keep : '';
  const keep = document.createElement('div');
  keep.className = 'vtt-dice-tray__keep';
  keep.setAttribute('role','group');
  keep.setAttribute('aria-label', labels.keep);
  keep.title = labels.keepTitle;
  const modes: KeepMode[] = ['', 'kh', 'kl'];
  const keepButtons = modes.map((mode,index) => {
    const control = button(['∑',labels.highest,labels.lowest][index], () => {keepMode=mode;render();},
      [labels.sum,labels.highest,labels.lowest][index]);
    control.dataset.diceKeep=mode||'sum';
    keep.append(control);
    return control;
  });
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
    keepMode = '';
    status.textContent = '';
    render();
    diceControls[0].add.focus();
  }, labels.reset);
  async function sendFormula(formula:string, focus:HTMLElement,crowTest?:CrowManualCheck) {
    if(sending||!available)return;
    if(document.activeElement===focus){tray.tabIndex=-1;tray.focus({preventScroll:true});}
    sending=true;status.textContent='';render();
    try {await onRoll(formula,crowTest);}
    catch {status.textContent=labels.failed;}
    finally {sending=false;render();if(document.activeElement===tray&&!('disabled' in focus&&focus.disabled))focus.focus({preventScroll:true});}
  }
  const roll = button(labels.roll, () => {
    const value=parsedFormula();
    if(value)void sendFormula(value.formula,roll);
  });
  const crowCaption=document.createElement('strong');crowCaption.textContent='2d10';
  crows.append(crowCaption);
  const crowsRolls=[-2,-1,0,1,2] as const;
  const crowButtons=crowsRolls.map(edge=>{
    const control=button(edge>0?'+'+edge:String(edge),()=>{
      const check={level:edge,modifier};const formula=crowManualFormula(check);
      if(formula)void sendFormula(formula,control,check);
    });
    control.dataset.crowsCheck=String(edge);crows.append(control);return control;
  });
  function relabelCrows(ru:boolean){
    crows.setAttribute('aria-label',ru?'Проверка Crows 2d10':'Crows 2d10 check');
    crowButtons.forEach((b,index)=>{
      const edge=crowsRolls[index],formula=crowManualFormula({level:edge,modifier})??'2d10';
      b.dataset.formula=formula;
      const label=(edge<0?(ru?'Помеха ':'Bane ')+Math.abs(edge):edge>0?(ru?'Преимущество ':'Edge ')+edge:(ru?'Обычная проверка':'Normal check'))+' · '+formula;
      b.setAttribute('aria-label',label);b.title=label;
    });
  }
  relabelCrows(language==='ru');
  roll.setAttribute('data-vtt-dice-submit', '');
  actions.append(preview, reset, roll);

  const status = document.createElement('div');
  status.className = 'vtt-dice-tray__status';
  status.setAttribute('role', 'status');
  tray.append(crows,dice, selection, settings, actions, status);
  render();

  return Object.assign(tray, {
    formula:()=>parsedFormula()?.formula,
    snapshot: () => ({counts: new Map(counts), modifier, keep: keepMode}),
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
      [labels.sum,labels.highest,labels.lowest].forEach((label,index) => {describe(keepButtons[index],label);keepButtons[index].textContent=index===0?'∑':label;});
      modifierGroup.setAttribute('aria-label',labels.modifier);
      preview.setAttribute('aria-label',labels.formula);
      describe(decrease,labels.subtract);
      describe(increase,labels.increase);
      describe(reset,labels.reset);
      roll.textContent = labels.roll;relabelCrows(next==='ru');
      if (wasFailed) status.textContent = labels.failed;
      render();
    }
  });

  function parsedFormula(extraDie?: number) {
    const mode = keepMode;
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
    keepButtons.forEach((b,index)=>b.setAttribute('aria-pressed',String(modes[index]===keepMode)));
    reset.disabled = !counts.size && !modifier && !keepMode;
    // Do not reserve a row for inactive controls. Selecting an ordinary die
    // exposes keep/reset/roll immediately; Crows modifiers stay available.
    reset.hidden = reset.disabled;
    roll.hidden = !value;
    actions.hidden = reset.hidden && roll.hidden;
    keep.hidden = !counts.size && !keepMode;
    roll.disabled = !value || sending || !available;
    crowButtons.forEach(b=>b.disabled=sending||!available||Math.abs(modifier)>97);
    relabelCrows(labels===translations.ru);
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
