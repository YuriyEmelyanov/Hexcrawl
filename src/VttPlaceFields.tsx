import {useRef,useState} from 'react';
import type {HeroPlayer} from './vttHeroAccess';

export function FieldAccess({field,label,all,ids,players,disabled,ru,change,reference=false}:{
  reference?:boolean; field:string; label:string; all:boolean; ids:string[]; players:HeroPlayer[]; disabled:boolean; ru:boolean;
  change:(open:boolean,playerId?:string)=>void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded,setExpanded] = useState(false);
  const visible = all || ids.length>0;
  const audience = all ? (ru?'Все игроки':'All players') : !visible ? (ru?'Только мастер':'GM only')
    : ids.map(id=>players.find(p=>p.id===id)?.name ?? (ru?'Участник':'Member')).join(', ');
  const action = visible ? (ru?'Скрыть от всех':'Hide from everyone') : (ru?'Открыть всем':'Show everyone');
  return <div className="place-access" onKeyDown={e=>{
    if(e.key==='Escape' && expanded && !all){
      e.preventDefault();
      e.stopPropagation();
      setExpanded(false);
      trigger.current?.focus();
    }
  }}>
    <div className="place-row">
      <strong>{label}</strong>
      {players.length && !all ? <button type="button" ref={trigger} className="place-audience" data-vtt-point-audience={reference ? undefined : field}
        data-reference-audience={reference ? field : undefined} aria-label={label+' · '+audience}
        aria-expanded={expanded} disabled={disabled} onClick={()=>setExpanded(!expanded)}>
        {audience} <span aria-hidden>⌄</span>
      </button> : <small>{audience}</small>}
      <button type="button" className="place-eye" data-vtt-point-field={reference ? undefined : field}
        data-vtt-reference-reading={reference && field==='body' ? true : undefined}
        data-vtt-reference-section-reading={reference && field!=='body' ? true : undefined} aria-pressed={visible}
        title={action} aria-label={label+' · '+action} disabled={disabled}
        onClick={()=>{setExpanded(false);change(!visible);}}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
          {!visible && <path d="M3 3L21 21"/>}
        </svg>
      </button>
    </div>
    {expanded && !all && <div className="place-readers">
      {players.map(p=><label key={p.id}><input type="checkbox" checked={ids.includes(p.id)}
        disabled={disabled || (!p.hasAccess && !ids.includes(p.id))}
        onChange={e=>change(e.currentTarget.checked,p.id)}/>{p.name}
        {!p.hasAccess && (ru?' · без личной ссылки':' · no personal link')}</label>)}
      <button type="button" className="secondary" disabled={disabled}
        onClick={()=>{setExpanded(false);change(true);}}>{ru?'Открыть всем':'Show everyone'}</button>
    </div>}
  </div>;
}

export function CardSearch({cards,ru,disabled,choose,drag=false}:{
  cards:{id:string;title:string}[];ru:boolean;disabled:boolean;
  choose:(id:string,origin:HTMLElement)=>void;drag?:boolean;
}) {
  const [term,setTerm]=useState('');
  const matches=cards.filter(c=>c.title.toLowerCase().includes(term.trim().toLowerCase()));
  const title=ru?'Поиск карточки':'Find a card';
  return <div className="place-search">
    <input type="search" aria-label={title} placeholder={title} value={term} disabled={disabled}
      onChange={e=>setTerm(e.currentTarget.value)}/>
    <div className="place-results">
      {matches.map(c=><button type="button" key={c.id} data-card-result={c.id}
        {...(drag && cardDrag(c.id,disabled))} disabled={disabled}
        onClick={e=>choose(c.id,e.currentTarget)}>{c.title}</button>)}
      {!matches.length && <small>{ru?'Нет совпадений':'No matches'}</small>}
    </div>
  </div>;
}

export const cardMime='application/x-hexcrawl-reference';
export function cardDrag(id:string,disabled:boolean) {
  return {draggable:!disabled,onDragStart:(event:React.DragEvent)=>{
    event.dataTransfer.effectAllowed='link';
    event.dataTransfer.setData(cardMime,id);
  }};
}
