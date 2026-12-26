import {useState} from 'react';

type Props = {
  description?: string;
  language: 'ru' | 'en';
  disabled: boolean;
  save: (description: string) => Promise<boolean | undefined>;
};

export default function VttPlaceDescription({description, language, disabled, save}: Props) {
  const [draft, setDraft] = useState<string>();
  const ru = language === 'ru';
  if (draft === undefined) {
    return <button type="button" className={'place-edit'+(description?' readable-prose':'')} aria-label={ru ? "Изменить описание" : "Edit description"} data-vtt-place-description-edit disabled={disabled}
      onClick={() => setDraft(description ?? '')}>
      {description || (ru ? 'Добавить описание' : 'Add description')}
    </button>;
  }
  return <form data-vtt-place-description-form onSubmit={async event => {
    event.preventDefault();
    if (await save(draft)) setDraft(undefined);
  }}>
    <label>{ru ? 'Описание места' : 'Place description'}
      <textarea autoFocus rows={3} maxLength={4000} value={draft} disabled={disabled}
        onChange={event => setDraft(event.currentTarget.value)}/>
    </label>
    <div className="controls">
      <button type="submit" disabled={disabled || draft === (description ?? '')}>{ru ? 'Сохранить' : 'Save'}</button>
      <button type="button" className="secondary" disabled={disabled} onClick={() => setDraft(undefined)}>
        {ru ? 'Отмена' : 'Cancel'}
      </button>
    </div>
  </form>;
}
