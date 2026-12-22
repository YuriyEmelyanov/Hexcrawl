import { WORLD_FIELD_LIMITS, type MapWorld } from './crowsWorld';

type Props = {
  world?: MapWorld;
  language: 'ru' | 'en';
  editing?: boolean;
  inline?: boolean;
  onEditField: (field: keyof MapWorld, value: string) => void;
};

export function MapWorldInfo({ world, language, editing, inline, onEditField }: Props) {
  const ru = language === 'ru';
  const title = ru ? 'Мир' : 'World';
  const nameLabel = ru ? 'Название мира' : 'World name';
  const descriptionLabel = ru ? 'Описание мира' : 'World description';

  const contents = editing ? <>
      <label>{nameLabel}
        <input key={world?.name} defaultValue={world?.name ?? ''} maxLength={WORLD_FIELD_LIMITS.name}
          onBlur={event => {
            if (event.currentTarget.value !== (world?.name ?? '')) onEditField('name', event.currentTarget.value);
          }} />
      </label>
      <label>{descriptionLabel}
        <textarea key={world?.description} defaultValue={world?.description ?? ''} maxLength={WORLD_FIELD_LIMITS.description} rows={4}
          onBlur={event => {
            if (event.currentTarget.value !== (world?.description ?? '')) onEditField('description', event.currentTarget.value);
          }} />
      </label>
    </> : world?.description && <p>{world.description}</p>;
  if(inline)return <div className="world-info world-info--inline" data-world-info>
    {!editing&&world?.name&&<p><strong>{world.name}</strong></p>}
    {contents}
    {!editing&&!world?.name&&!world?.description&&<p>{ru?'У мира пока нет названия и описания.':'This world has no name or description yet.'}</p>}
  </div>;
  return <details className="world-info" data-world-info>
    <summary><strong>{title}</strong>{world?.name ? ' · ' + world.name : ''}</summary>
    {contents}
  </details>;
}
