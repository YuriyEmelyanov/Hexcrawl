import { useState, type ReactNode } from 'react';
import { WORLD_FIELD_LIMITS, type MapWorld } from './crowsWorld';

type Props = {
  world?: MapWorld;
  language: 'ru' | 'en';
  editing?: boolean;
  inline?: boolean;
  direct?: boolean;
  nameActions?: ReactNode;
  onEditField: (field: keyof MapWorld, value: string) => void;
};

export function MapWorldInfo({ world, language, editing, inline, direct, nameActions, onEditField }: Props) {
  const ru = language === 'ru';
  const title = ru ? 'Мир' : 'World';
  const nameLabel = ru ? 'Название мира' : 'World name';
  const descriptionLabel = ru ? 'Описание мира' : 'World description';

  const [active,setActive]=useState<keyof MapWorld>();
  const directField=(field:keyof MapWorld,label:string)=>{
    const value=world?.[field]??'';
    const finish=(next:string)=>{if(next!==value)onEditField(field,next);setActive(undefined);};
    return <div key={field} className={'world-direct-field world-direct-field--'+field}>{active===field?
      field==='name'?<input aria-label={label} autoFocus defaultValue={value} maxLength={WORLD_FIELD_LIMITS.name} onBlur={e=>finish(e.currentTarget.value)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=value;e.currentTarget.blur();}}}/>:
      <textarea aria-label={label} autoFocus defaultValue={value} rows={4} maxLength={WORLD_FIELD_LIMITS.description} onBlur={e=>finish(e.currentTarget.value)} onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.value=value;e.currentTarget.blur();}}}/>:
      <button type="button" className={'direct-value'+(field==='description'&&value?' readable-prose':'')} aria-label={label} onClick={()=>setActive(field)}>{value||label}</button>}{field==='name'&&nameActions}</div>;
  };
  const contents = editing && direct ? <>{directField('name',nameLabel)}{directField('description',descriptionLabel)}</> : editing ? <>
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
    </> : world?.description && <p className="readable-prose">{world.description}</p>;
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
