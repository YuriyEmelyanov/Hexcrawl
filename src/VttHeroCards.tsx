import {useRef, useState, type ChangeEvent, type ReactNode} from 'react';
import {heroCardBundle, heroCardDescriptionLength, heroCardFileBytes, heroCardNameLength, readHeroCardBundle, readHeroCardFields,
  type HeroCard, type HeroCardAction} from './vttHeroCards';

type SharedProps = {
  cards: HeroCard[];
  language: 'ru' | 'en';
  disabled: boolean;
  action: (kind: HeroCardAction['kind'], options: Omit<HeroCardAction, 'kind'>) => Promise<boolean | undefined>;
};

export function VttHeroCardPanel({cards, language, disabled, action}: SharedProps) {
  const ru = language === 'ru';
  const [draft, setDraft] = useState<{id: string; revision?: number; name: string; description: string}>();
  const [failed, setFailed] = useState(false);
  return <details className="vtt-panel-section" data-vtt-section="heroes">
    <summary>{ru ? 'Герои' : 'Heroes'}</summary>
    <div className="controls">
      {cards.map(card => <button type="button" key={card.id} className="secondary" disabled={disabled}
        aria-pressed={draft?.id === card.id} onClick={() => {setDraft(card); setFailed(false);}}>{card.name}</button>)}
      <button type="button" disabled={disabled} onClick={() => {
        setDraft({id:crypto.randomUUID(), name:'', description:''});
        setFailed(false);
      }}>{ru ? 'Добавить героя' : 'Add hero'}</button>
    </div>
    {draft && <form className="vtt-hero-card" onSubmit={async event => {
      event.preventDefault();
      const card = readHeroCardFields(draft);
      if (!card || disabled) return;
      const saved = await action(draft.revision === undefined ? 'create-hero' : 'edit-hero',
        {id:draft.id, card, cardRevision:draft.revision});
      setFailed(!saved);
      if (saved) setDraft(undefined);
    }}>
      <label>{ru ? 'Имя' : 'Name'}
        <input required maxLength={heroCardNameLength} value={draft.name} disabled={disabled}
          onChange={event => setDraft({...draft, name:event.currentTarget.value})}/>
      </label>
      <label>{ru ? 'Описание' : 'Description'}
        <textarea rows={3} maxLength={heroCardDescriptionLength} value={draft.description} disabled={disabled}
          onChange={event => setDraft({...draft, description:event.currentTarget.value})}/>
      </label>
      <div className="controls">
        <button type="submit" disabled={disabled || !draft.name.trim()}>{ru ? 'Сохранить героя' : 'Save hero'}</button>
        <button type="button" className="secondary" disabled={disabled}
          onClick={() => {setDraft(undefined); setFailed(false);}}>{ru ? 'Отмена' : 'Cancel'}</button>
      </div>
      {failed && <small role="alert">{ru ? 'Не удалось сохранить героя. Сверьте карточку и подключение.'
        : 'Unable to save the hero. Check the card and connection.'}</small>}
    </form>}
  </details>;
}

export function VttHeroCardFiles({cards, language, disabled, action, download, children}: SharedProps & {
  download: (blob: Blob, filename: string) => void;
  children: ReactNode;
}) {
  const ru = language === 'ru';
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = cards.filter(card => selected.includes(card.id));
  const [error, setError] = useState<'invalid' | 'failed'>();
  const pending = useRef<{id: string; bundle: ReturnType<typeof heroCardBundle>}>();
  const importCards = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || disabled) return;
    let bundle;
    try {
      bundle = file.size <= heroCardFileBytes && readHeroCardBundle(JSON.parse(await file.text()));
    } catch {
      bundle = null;
    }
    if (!bundle) {
      setError('invalid');
      return;
    }
    const previous = pending.current;
    const id = previous && JSON.stringify(previous.bundle) === JSON.stringify(bundle) ? previous.id : crypto.randomUUID();
    pending.current = {id, bundle};
    if (await action('import-heroes', {id, bundle})) {
      pending.current = undefined;
      setError(undefined);
    } else setError('failed');
  };
  return <details className="vtt-panel-section" data-vtt-section="files" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{ru ? 'Файлы карты' : 'Map files'}</summary>
    {children}
    <fieldset className="vtt-hero-card">
      <legend>{ru ? 'Карточки героев' : 'Hero cards'}</legend>
      {cards.map(card => <label className="vtt-hero-card__selection" key={card.id}>
        <input type="checkbox" checked={selected.includes(card.id)} onChange={event => {
          const checked = event.currentTarget.checked;
          setSelected(current => checked ? [...current, card.id] : current.filter(id => id !== card.id));
        }}/>{card.name}
      </label>)}
      <div className="controls">
        <button type="button" className="secondary" disabled={!chosen.length || disabled} onClick={() =>
          download(new Blob([JSON.stringify(heroCardBundle(chosen))], {type:'application/json'}), 'hexcrawl-heroes.json')}>
          {ru ? 'Выгрузить карточки' : 'Export hero cards'}
        </button>
        <label>{ru ? 'Загрузить карточки' : 'Import hero cards'}
          {open && <input type="file" disabled={disabled} accept="application/json,.json" onChange={event => void importCards(event)}/>}
        </label>
      </div>
      {error && <small role="alert">{error === 'invalid'
        ? (ru ? 'Файл карточек повреждён, слишком большой или имеет неподдерживаемую версию.'
          : 'The hero cards file is invalid, too large, or uses an unsupported version.')
        : (ru ? 'Не удалось применить файл. Сверьте карточки и подключение.'
          : 'Unable to apply the file. Check the hero cards and connection.')}</small>}
    </fieldset>
  </details>;
}
