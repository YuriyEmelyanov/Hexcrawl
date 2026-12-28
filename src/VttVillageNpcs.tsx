import React,{useEffect,useId,useRef,useState} from 'react';
import {heroAvatarIds} from '../scripts/vtt-preview/hero-identity.mjs';
import {crowPT3Opponents} from '../scripts/vtt-preview/crow-opponents-catalog.mjs';
import {crowRelationships} from '../scripts/vtt-preview/crow-profile-locale.mjs';

export type VillageNpcContact={id:string;name:string;pointId?:string;portrait:string};
type HireChoice={id:string;name:string;playerId:string;playerName:string;wage:number;price:number;power:number;gold:number};
type Relationship={heroId:string;heroName:string;relationship:string;benefit:string};
export type VillageNpcView=VillageNpcContact&{pointId:string;nameEn?:string;profession:string;professionEn?:string;appearance:string;description:string;
  institution?:string;formerInstitution?:string;detached?:boolean;manual?:boolean;open?:boolean;notes?:string;goal?:string;
  portraitId?:string;templateId?:string;hired?:boolean;controlled?:boolean;hiredOnce?:boolean;canDismiss?:boolean;visitBasis?:string;employment?:{playerId:string;payerId:string;requestId:string};hireChoices?:HireChoice[];relationships:Relationship[];canInteract:boolean};
type Hero={id:string;name:string;archived?:true;crow?:{villageId?:string;hirelingProfile?:string}};
type Props={pointId?:string;rows:VillageNpcView[];heroes:Hero[];
  language:'ru'|'en';disabled:boolean;send:(data:Record<string,unknown>)=>Promise<unknown>;battle?:{id:string;revision:number};addBattle?:(npcId:string)=>Promise<unknown>};
const profileChoices=crowPT3Opponents.filter(p=>p.category==='human');
const DEFAULT_TYPE='commoner';
const UNPLACED='legacy:poi:unassigned';
const portraitChoices=[...profileChoices.map(p=>({id:p.id,src:p.token,ru:p.name.ru,en:p.name.en})),
  ...heroAvatarIds.map(id=>({id,src:'/tokens/heroes/'+id+'.webp',ru:'Житель '+id.slice(-2),en:'Resident '+id.slice(-2)}))];
const portraitSrc=(id:string)=>portraitChoices.find(p=>p.id===id)?.src??portraitChoices.find(p=>p.id===DEFAULT_TYPE)!.src;
type Local={ru:boolean;disabled:boolean};
function NpcType({ru,disabled,value,onChange,inline=false}:{value:string;onChange:(id:string)=>void;inline?:boolean}&Local){
 const label=ru?'Тип NPC':'NPC type';
 const field=<select className={inline?'place-npc-type-inline':undefined} aria-label={label} title={label} value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>
  {profileChoices.map(p=><option key={p.id} value={p.id}>{ru?p.name.ru:p.name.en}</option>)}
 </select>;
 return inline?field:<label className="place-npc-type">{label}{field}</label>;
}
function usePortraitPicker(){
 const [open,setOpen]=useState(false),id=useId(),trigger=useRef<HTMLButtonElement>(null);
 return {open,id,trigger,toggle:()=>setOpen(v=>!v),close:()=>{setOpen(false);trigger.current?.focus({preventScroll:true});}};
}
type PortraitPicker=ReturnType<typeof usePortraitPicker>;
function PortraitTrigger({ru,disabled,src,picker}:{src:string;picker:PortraitPicker}&Local){
 const label=ru?'Изменить портрет NPC':'Change NPC portrait';
 return <button type="button" ref={picker.trigger} className="hx-hero-avatar-trigger place-npc-portrait-trigger"
  title={label} aria-label={label} aria-expanded={picker.open} aria-controls={picker.id} disabled={disabled}
  onClick={picker.toggle}><img className="hx-hero-avatar" src={src} alt="" draggable={false}/></button>;
}
function PortraitGrid({ru,disabled,picker,selected,onPick}:{selected:string;picker:PortraitPicker;onPick:(id:string)=>Promise<boolean>} & Local){
 const grid=useRef<HTMLDivElement>(null),[focusId,setFocusId]=useState(selected),[pending,setPending]=useState(false),pendingRef=useRef(false);
 const focus=(button:HTMLButtonElement|null|undefined)=>{
  if(!button||!grid.current)return;
  setFocusId(button.dataset.avatar??selected);button.focus({preventScroll:true});
  const area=grid.current.getBoundingClientRect(),box=button.getBoundingClientRect();
  if(box.top<area.top)grid.current.scrollTop+=box.top-area.top;
  else if(box.bottom>area.bottom)grid.current.scrollTop+=box.bottom-area.bottom;
 };
 useEffect(()=>{
  if(!picker.open)return;
  focus(grid.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]'));
 },[picker.open]);
 const pick=async (id:string)=>{
  if(disabled||pendingRef.current)return;
  if(id===selected){picker.close();return;}
  pendingRef.current=true;setPending(true);
  try{if(await onPick(id))picker.close();}
  finally{pendingRef.current=false;setPending(false);}
 };
 return <div id={picker.id} ref={grid} className="hx-hero-avatar-grid place-npc-portrait-grid" role="group"
  aria-label={ru?'Портреты NPC':'NPC portraits'} hidden={!picker.open} onKeyDown={e=>{
    if(pendingRef.current)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();picker.close();return;}
    const buttons=Array.from(grid.current?.querySelectorAll('button')??[]);
    const index=buttons.indexOf(e.target as HTMLButtonElement);
    if(index<0||!grid.current)return;
    const cols=getComputedStyle(grid.current).gridTemplateColumns.split(' ').length;
    const next=({ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index-cols,ArrowDown:index+cols,Home:0,End:buttons.length-1} as Record<string,number>)[e.key];
    if(next===undefined)return;
    e.preventDefault();e.stopPropagation();const b=buttons[Math.max(0,Math.min(next,buttons.length-1))];
    focus(b);
  }}>
  {picker.open&&portraitChoices.map(p=><button type="button" key={p.id} data-avatar={p.id} aria-label={(ru?'Портрет: ':'Portrait: ')+(ru?p.ru:p.en)}
   title={ru?p.ru:p.en} aria-pressed={p.id===selected} tabIndex={p.id===focusId?0:-1} disabled={disabled||pending}
   onClick={()=>void pick(p.id)}><img className="hx-hero-avatar" src={p.src} loading="lazy" alt="" draggable={false}/></button>)}
 </div>;
}

export function VttVillageNpcs({pointId,rows,heroes,language,disabled,send,battle,addBattle}:Props){
 const ru=language==='ru',tr=(r:string,e:string)=>ru?r:e;
 const [newName,setNewName]=useState(''),[profession,setProfession]=useState(''),[templateId,setTemplateId]=useState(DEFAULT_TYPE),
  [newPortrait,setNewPortrait]=useState<string|undefined>(),[adding,setAdding]=useState(false),[error,setError]=useState(false);
 const picker=usePortraitPicker();
 const effectivePortrait=newPortrait??templateId;
 const visible=rows.filter(r=>pointId?r.pointId===pointId&&!r.detached:r.detached);
 const eligibleHeroes=heroes.filter(h=>h.crow&&!h.archived&&!h.crow.hirelingProfile);
 const existingLink=(heroId:string)=>rows.find(npc=>npc.relationships.some(r=>r.heroId===heroId));
 const run=async(data:Record<string,unknown>)=>{setError(false);try{const ok=await send(data);if(ok!==true){setError(true);return false;}return true;}catch{setError(true);return false;}};
 const closeCreate=()=>{picker.close();setAdding(false);setNewName('');setProfession('');setTemplateId(DEFAULT_TYPE);setNewPortrait(undefined);};
 if(!pointId&&!visible.length)return null;
 return <section className="place-npcs" data-village-npcs={pointId??'detached'}>
  <strong>{pointId?tr('Жители','Inhabitants'):visible.every(r=>r.pointId===UNPLACED)?tr('Связи без указанного места','Connections without a location'):tr('Жители без места','Inhabitants without a location')}</strong>
  {visible.map(npc=><NpcRow key={npc.id} npc={npc} heroes={eligibleHeroes} existingLink={existingLink}
      ru={ru} disabled={disabled} save={changes=>run({op:'edit',npcId:npc.id,changes})}
      employment={data=>run({npcId:npc.id,requestId:crypto.randomUUID(),...data})}
      relation={(heroId,changes)=>run({op:'relation',npcId:npc.id,heroId,...changes})}
      link={heroId=>run({op:'link',npcId:npc.id,heroId})} addBattle={battle&&addBattle&&!npc.detached&&!npc.hired?()=>void addBattle(npc.id):undefined}/>)}
  {pointId&&<>{adding?<form className="place-npc-edit" onSubmit={async e=>{
    e.preventDefault();if(!newName.trim()||!profession.trim())return;
    if(await run({op:'create',pointId,name:newName.trim(),profession:profession.trim(),templateId,portraitId:effectivePortrait}))closeCreate();
   }}>
    <div className="place-npc-create-head">
     <PortraitTrigger ru={ru} disabled={disabled} src={portraitSrc(effectivePortrait)} picker={picker}/>
     <NpcType ru={ru} disabled={disabled} value={templateId} onChange={setTemplateId}/>
    </div>
    <PortraitGrid ru={ru} disabled={disabled} picker={picker} selected={effectivePortrait} onPick={async id=>{setNewPortrait(id);return true;}}/>
    <label>{tr('Имя','Name')}<input aria-label={tr('Имя NPC','NPC name')} maxLength={80} value={newName} onChange={e=>setNewName(e.target.value)} required/></label>
    <label>{tr('Профессия','Occupation')}<input aria-label={tr('Профессия NPC','NPC occupation')} maxLength={100} value={profession} onChange={e=>setProfession(e.target.value)} required/></label>
    <div className="place-npc-connect"><button disabled={disabled}>{tr('Создать','Create')}</button><button type="button" onClick={closeCreate}>{tr('Отмена','Cancel')}</button></div>
   </form>:<button type="button" disabled={disabled} data-npc-add onClick={()=>setAdding(true)}>{tr('Добавить жителя','Add inhabitant')}</button>}</>}
  {error&&<small role="alert">{tr('Не сохранено. Повторите после обновления.','Not saved. Try again after refresh.')}</small>}
 </section>;
}
type RowProps={npc:VillageNpcView;heroes:Hero[];ru:boolean;disabled:boolean;save:(changes:Record<string,unknown>)=>Promise<boolean>;
 relation:(heroId:string,changes:Partial<Pick<Relationship,'relationship'|'benefit'>>)=>Promise<boolean>;
 existingLink:(heroId:string)=>VillageNpcView|undefined;link:(heroId:string)=>Promise<boolean>;employment:(data:Record<string,unknown>)=>Promise<boolean>;addBattle?:()=>void};
function NpcRow({npc,heroes,ru,disabled,save,relation,existingLink,link,employment,addBattle}:RowProps){
 const tr=(r:string,e:string)=>ru?r:e,[edit,setEdit]=useState(false),[draft,setDraft]=useState<Record<string,string>>({}),[hero,setHero]=useState(''),[choice,setChoice]=useState('');
 const [relationDraft,setRelationDraft]=useState<Relationship|null>(null);
 const relationBase=useRef<Relationship|null>(null);
 useEffect(()=>{if(relationDraft&&!npc.relationships.some(r=>r.heroId===relationDraft.heroId))setRelationDraft(null);},[npc.relationships,relationDraft?.heroId]);
 const relationSuggestions=useId();
 const picker=usePortraitPicker();
 const eligible=(npc.hireChoices??[]).find(c=>c.id+'|'+c.playerId===choice);
 const name=ru?npc.name:npc.nameEn??npc.name,profession=ru?npc.profession:npc.professionEn??npc.profession;
 const typeLabel=profileChoices.find(p=>p.id===(npc.templateId??DEFAULT_TYPE))?.name[ru?'ru':'en'];
 const fields=[['name','Имя','Name',80],['profession','Профессия','Occupation',100],['appearance','Внешность','Appearance',4000],
  ['description','Описание для игроков','Public description',4000],['notes','Заметки мастера','GM notes',4000],['goal','Скрытая цель','Secret goal',4000]] as const;
 const begin=()=>{setDraft(Object.fromEntries(fields.map(([k])=>[k,String(npc[k]??'')])));setEdit(true);};
 const availableHeroes=heroes.filter(h=>!npc.relationships.some(r=>r.heroId===h.id));
 const selectedHero=availableHeroes.find(h=>h.id===hero);
 const previous=selectedHero&&existingLink(selectedHero.id);
 const oldName=previous&&(ru?previous.name:previous.nameEn??previous.name);
 return <article className="place-npc" data-village-npc={npc.id}>
  <header className="place-npc-head"><PortraitTrigger ru={ru} disabled={disabled} src={npc.portrait} picker={picker}/><div><strong>{name}</strong>{profession!==typeLabel&&<div>{profession}</div>}
    {npc.hiredOnce?<small>{typeLabel}</small>:<NpcType inline ru={ru} disabled={disabled} value={npc.templateId??DEFAULT_TYPE} onChange={id=>void save({templateId:id})}/>}
    <small>{[npc.institution&&tr('Учреждение','Institution'),npc.relationships.length&&tr('Связь','Connection'),npc.manual&&tr('Мастерский','GM-created'),npc.formerInstitution&&tr('Бывший управляющий','Former steward'),npc.hired&&tr('Нанят','Hired'),npc.detached&&(npc.pointId===UNPLACED?tr('Место не указано','Location unspecified'):tr('Место удалено','Location removed'))].filter(Boolean).join(' · ')}</small></div>
    <button type="button" data-npc-edit disabled={disabled} onClick={begin}>{tr('Изменить','Edit')}</button>
  </header>
  <PortraitGrid ru={ru} disabled={disabled} picker={picker} selected={npc.portraitId??DEFAULT_TYPE} onPick={id=>save({portraitId:id})}/>
  {edit&&<form className="place-npc-edit" onSubmit={async e=>{e.preventDefault();if(await save(draft))setEdit(false);}}>
    {fields.map(([key,r,e,max])=><label key={key}>{tr(r,e)}{max<=100?<input aria-label={tr(r,e)} maxLength={max} required value={draft[key]??''} onChange={event=>setDraft({...draft,[key]:event.target.value})}/>:<textarea aria-label={tr(r,e)} rows={2} maxLength={max} value={draft[key]??''} onChange={event=>setDraft({...draft,[key]:event.target.value})}/>}</label>)}
    <div className="place-npc-connect"><button disabled={disabled}>{tr('Сохранить','Save')}</button><button type="button" onClick={()=>setEdit(false)}>{tr('Отмена','Cancel')}</button></div>
  </form>}
  {!edit&&<details><summary>{tr('Сведения','Details')}</summary>
    {npc.appearance&&<p>{npc.appearance}</p>}{npc.description&&<p>{npc.description}</p>}{npc.notes&&<p>{tr('Мастер: ','GM: ')}{npc.notes}</p>}{npc.goal&&<p>{tr('Цель: ','Goal: ')}{npc.goal}</p>}
    <label><input type="checkbox" checked={npc.open===true} disabled={disabled} onChange={e=>void save({open:e.target.checked})}/>{tr('Открыт всем игрокам','Visible to all players')}</label>
  {!!availableHeroes.length&&!npc.detached&&<div className="place-npc-connect place-npc-link-controls"><select aria-label={tr('Связать с героем','Connect to hero')} value={selectedHero?.id??''} disabled={disabled} onChange={e=>setHero(e.target.value)}><option value="">{tr('Выбрать героя','Select hero')}</option>{availableHeroes.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select>
   <button type="button" disabled={disabled||!selectedHero} onClick={async()=>{if(selectedHero&&await link(selectedHero.id))setHero('');}}>{previous?tr('Сменить NPC','Change NPC'):tr('Связать','Link')}</button>
   {previous&&<small className="place-npc-current-link">{tr('Сейчас связан с: ','Currently connected to: ')}{oldName}</small>}
  </div>}
    {npc.hired?<><small>{npc.institution?tr('Управляющий нанят; учреждение сохраняется.','Steward hired; institution remains.'):tr('Под управлением игрока','Under player control')}</small>{npc.canDismiss&&<button type="button" data-npc-dismiss disabled={disabled} onClick={()=>void employment({op:'dismiss',expectedHire:npc.employment?.requestId,visitBasis:npc.visitBasis})}>{tr('Уволить','Dismiss')}</button>}</>:!!npc.hireChoices?.length&&<div className="place-npc-connect"><select aria-label={tr('Нанять для героя','Hire for hero')} value={choice} onChange={e=>setChoice(e.target.value)}><option value="">{tr('Кому нанять','Hire for')}</option>{npc.hireChoices.map(c=><option key={c.id+'|'+c.playerId} value={c.id+'|'+c.playerId}>{c.name} · {c.playerName} ({c.gold} {tr('зм','gc')})</option>)}</select>{eligible&&<><small>{tr('Сила','Power')} {eligible.power} · {eligible.wage} {tr('зм/день','gc/day')}{eligible.price===0?' · '+tr('День уже оплачен','Day already paid'):''}</small><button type="button" data-npc-hire disabled={disabled||eligible.gold<eligible.price} onClick={()=>void employment({op:'hire',payerId:eligible.id,playerId:eligible.playerId,price:eligible.price})}>{tr('Нанять','Hire')} · {eligible.price} {tr('зм','gc')}</button></>}</div>}
    {addBattle&&<button type="button" disabled={disabled} data-npc-add-battle onClick={addBattle}>{tr('В текущую сцену боя','Add to current battle')}</button>}
  </details>}
  {npc.relationships.map(r=><div key={r.heroId} className="place-npc-relation" data-npc-relation={r.heroId}>
    {relationDraft?.heroId===r.heroId?<form className="place-npc-edit" onSubmit={async e=>{
      e.preventDefault();const changes:Partial<Pick<Relationship,'relationship'|'benefit'>>={};
      if(relationDraft.relationship!==relationBase.current?.relationship)changes.relationship=relationDraft.relationship;
      if(relationDraft.benefit!==relationBase.current?.benefit)changes.benefit=relationDraft.benefit;
      if(!Object.keys(changes).length||await relation(r.heroId,changes))setRelationDraft(null);
     }}><strong>{r.heroName}</strong>
      <label>{tr('Связь','Relationship')}<input aria-label={tr('Связь','Relationship')} maxLength={500} list={relationSuggestions} value={relationDraft.relationship} onChange={e=>setRelationDraft({...relationDraft,relationship:e.target.value})}/></label>
      <datalist id={relationSuggestions}>{crowRelationships.map(r=><option key={r[0]} value={r[ru?1:0]}/>)}<option value={tr('Другое','Other')}/></datalist>
      <label>{tr('Выгода связи','Relationship benefit')}<textarea aria-label={tr('Выгода связи','Relationship benefit')} rows={2} maxLength={500} value={relationDraft.benefit} onChange={e=>setRelationDraft({...relationDraft,benefit:e.target.value})}/></label>
      <div className="place-npc-connect"><button disabled={disabled}>{tr('Сохранить связь','Save relationship')}</button><button type="button" onClick={()=>setRelationDraft(null)}>{tr('Отмена','Cancel')}</button></div>
     </form>:<button type="button" className="secondary place-npc-relation-summary" data-npc-relation-edit aria-label={tr('Изменить связь','Edit relationship')+' · '+r.heroName}
      disabled={disabled} onClick={()=>{relationBase.current={...r};setRelationDraft({...r});}}><span><strong>{r.heroName}</strong>{r.relationship&&' · '+r.relationship}{r.benefit&&<small title={r.benefit}>{r.benefit}</small>}</span><span aria-hidden="true">✎</span></button>}
  </div>)}
 </article>;
}
