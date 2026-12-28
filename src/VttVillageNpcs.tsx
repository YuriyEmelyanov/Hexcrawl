import React,{useState} from 'react';
import {heroAvatarIds} from '../scripts/vtt-preview/hero-identity.mjs';
import {crowPT3Opponents} from '../scripts/vtt-preview/crow-opponents-catalog.mjs';
export type VillageNpcContact={id:string;name:string;pointId?:string;portrait:string};
type HireChoice={id:string;name:string;playerId:string;playerName:string;wage:number;price:number;power:number;gold:number};
export type VillageNpcView=VillageNpcContact&{pointId:string;nameEn?:string;profession:string;professionEn?:string;appearance:string;description:string;
  institution?:string;formerInstitution?:string;detached?:boolean;manual?:boolean;open?:boolean;notes?:string;goal?:string;
  portraitId?:string;templateId?:string;hired?:boolean;controlled?:boolean;hiredOnce?:boolean;canDismiss?:boolean;visitBasis?:string;employment?:{playerId:string;payerId:string;requestId:string};hireChoices?:HireChoice[];relationships:{heroId:string;heroName:string;relationship:string;benefit:string}[];canInteract:boolean};
type Props={pointId?:string;rows:VillageNpcView[];heroes:{id:string;name:string;crow?:{villageId?:string;hirelingProfile?:string}}[];
  language:'ru'|'en';disabled:boolean;send:(data:Record<string,unknown>)=>Promise<unknown>;battle?:{id:string;revision:number};addBattle?:(npcId:string)=>Promise<unknown>};
const profileChoices=crowPT3Opponents.filter(p=>p.category==='human');
export function VttVillageNpcs({pointId,rows,heroes,language,disabled,send,battle,addBattle}:Props){
 const ru=language==='ru',tr=(r:string,e:string)=>ru?r:e;
 const [newName,setNewName]=useState(''),[profession,setProfession]=useState(''),[adding,setAdding]=useState(false),[error,setError]=useState(false);
 const visible=rows.filter(r=>pointId?r.pointId===pointId&&!r.detached:r.detached);
 const run=async(data:Record<string,unknown>)=>{setError(false);try{const ok=await send(data);if(ok!==true){setError(true);return false;}return true;}catch{setError(true);return false;}};
 if(!pointId&&!visible.length)return null;
 return <section className="place-npcs" data-village-npcs={pointId??'detached'}>
  <strong>{pointId?tr('Жители','Inhabitants'):tr('Жители удалённых мест','Inhabitants of removed places')}</strong>
  {visible.map(npc=><NpcRow key={npc.id} npc={npc} heroes={heroes.filter(h=>h.crow?.villageId===npc.pointId&&!h.crow?.hirelingProfile)}
      ru={ru} disabled={disabled} save={changes=>run({op:'edit',npcId:npc.id,changes})}
      employment={data=>run({npcId:npc.id,requestId:crypto.randomUUID(),...data})}
      link={heroId=>void run({op:'link',npcId:npc.id,heroId})} addBattle={battle&&addBattle&&!npc.detached&&!npc.hired?()=>void addBattle(npc.id):undefined}/>)}
  {pointId&&<>{adding?<form className="place-npc-edit" onSubmit={async e=>{e.preventDefault();if(!newName.trim()||!profession.trim())return;if(await run({op:'create',pointId,name:newName.trim(),profession:profession.trim()})){setNewName('');setProfession('');setAdding(false);}}}>
     <label>{tr('Имя','Name')}<input aria-label={tr('Имя NPC','NPC name')} maxLength={80} value={newName} onChange={e=>setNewName(e.target.value)} required/></label>
     <label>{tr('Профессия','Occupation')}<input aria-label={tr('Профессия NPC','NPC occupation')} maxLength={100} value={profession} onChange={e=>setProfession(e.target.value)} required/></label>
     <button disabled={disabled}>{tr('Создать','Create')}</button><button type="button" onClick={()=>setAdding(false)}>{tr('Отмена','Cancel')}</button>
   </form>:<button type="button" disabled={disabled} data-npc-add onClick={()=>setAdding(true)}>{tr('Добавить жителя','Add inhabitant')}</button>}</>}
  {error&&<small role="alert">{tr('Не сохранено. Повторите после обновления.','Not saved. Try again after refresh.')}</small>}
 </section>;
}
type RowProps={npc:VillageNpcView;heroes:Props['heroes'];ru:boolean;disabled:boolean;save:(changes:Record<string,unknown>)=>Promise<boolean>;link:(heroId:string)=>void;employment:(data:Record<string,unknown>)=>Promise<boolean>;addBattle?:()=>void};
function NpcRow({npc,heroes,ru,disabled,save,link,employment,addBattle}:RowProps){
 const tr=(r:string,e:string)=>ru?r:e, [edit,setEdit]=useState(false),[draft,setDraft]=useState<Record<string,string>>({}),[hero,setHero]=useState(''),[choice,setChoice]=useState('');
 const eligible=(npc.hireChoices??[]).find(c=>c.id+'|'+c.playerId===choice);
 const name=ru?npc.name:npc.nameEn??npc.name,profession=ru?npc.profession:npc.professionEn??npc.profession;
 const fields=[['name','Имя','Name',80],['profession','Профессия','Occupation',100],['appearance','Внешность','Appearance',4000],
  ['description','Описание для игроков','Public description',4000],['notes','Заметки мастера','GM notes',4000],['goal','Скрытая цель','Secret goal',4000]] as const;
 const begin=()=>{setDraft(Object.fromEntries(fields.map(([k])=>[k,String(npc[k]??'')])));setEdit(true);};
 return <article className="place-npc" data-village-npc={npc.id}>
  <header className="place-npc-head"><img src={npc.portrait} alt="" draggable={false}/><div><strong>{name}</strong><div>{profession}</div>
    <small>{[npc.institution&&tr('Учреждение','Institution'),npc.relationships.length&&tr('Связь','Connection'),npc.manual&&tr('Мастерский','GM-created'),npc.formerInstitution&&tr('Бывший управляющий','Former steward'),npc.hired&&tr('Нанят','Hired')].filter(Boolean).join(' · ')}</small></div>
    <button type="button" data-npc-edit disabled={disabled} onClick={begin}>{tr('Изменить','Edit')}</button>
  </header>
  {edit&&<form className="place-npc-edit" onSubmit={async e=>{e.preventDefault();if(await save(draft))setEdit(false);}}>
    {fields.map(([key,r,e,max])=><label key={key}>{tr(r,e)}{max<=100?<input aria-label={tr(r,e)} maxLength={max} required value={draft[key]??''} onChange={event=>setDraft({...draft,[key]:event.target.value})}/>:<textarea aria-label={tr(r,e)} rows={2} maxLength={max} value={draft[key]??''} onChange={event=>setDraft({...draft,[key]:event.target.value})}/>}</label>)}
    <button disabled={disabled}>{tr('Сохранить','Save')}</button><button type="button" onClick={()=>setEdit(false)}>{tr('Отмена','Cancel')}</button>
  </form>}
  {!edit&&<details><summary>{tr('Сведения','Details')}</summary>
    {npc.appearance&&<p>{npc.appearance}</p>}{npc.description&&<p>{npc.description}</p>}{npc.notes&&<p>{tr('Мастер: ','GM: ')}{npc.notes}</p>}{npc.goal&&<p>{tr('Цель: ','Goal: ')}{npc.goal}</p>}
    <label>{tr('Боевой шаблон','Battle template')}<select aria-label={tr('Боевой шаблон','Battle template')} value={npc.templateId} disabled={disabled||npc.hiredOnce} onChange={e=>void save({templateId:e.target.value})}>{profileChoices.map(p=><option key={p.id} value={p.id}>{ru?p.name.ru:p.name.en}</option>)}</select></label>
    <label>{tr('Портрет','Portrait')}<select aria-label={tr('Портрет','Portrait')} value={npc.portraitId} disabled={disabled} onChange={e=>void save({portraitId:e.target.value})}>{profileChoices.map(p=><option key={p.id} value={p.id}>{ru?p.name.ru:p.name.en}</option>)}{heroAvatarIds.map(id=><option key={id} value={id}>{tr('Житель ','Resident ')}{id.slice(-2)}</option>)}</select></label>
    <label><input type="checkbox" checked={npc.open===true} disabled={disabled} onChange={e=>void save({open:e.target.checked})}/>{tr('Открыт всем игрокам','Visible to all players')}</label>
    {npc.relationships.map(r=><p key={r.heroId}>{r.heroName} · {r.relationship} · {r.benefit}</p>)}
    {!!heroes.length&&!npc.detached&&<div className="place-npc-connect"><select aria-label={tr('Связать с героем','Connect to hero')} value={hero} onChange={e=>setHero(e.target.value)}><option value="">{tr('Выбрать героя','Select hero')}</option>{heroes.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select><button type="button" disabled={disabled||!hero} onClick={()=>link(hero)}>{tr('Связать','Link')}</button></div>}
    {npc.hired?<><small>{npc.institution?tr('Управляющий нанят; учреждение сохраняется.','Steward hired; institution remains.'):tr('Под управлением игрока','Under player control')}</small>{npc.canDismiss&&<button type="button" data-npc-dismiss disabled={disabled} onClick={()=>void employment({op:'dismiss',expectedHire:npc.employment?.requestId,visitBasis:npc.visitBasis})}>{tr('Уволить','Dismiss')}</button>}</>:!!npc.hireChoices?.length&&<div className="place-npc-connect"><select aria-label={tr('Нанять для героя','Hire for hero')} value={choice} onChange={e=>setChoice(e.target.value)}><option value="">{tr('Кому нанять','Hire for')}</option>{npc.hireChoices.map(c=><option key={c.id+'|'+c.playerId} value={c.id+'|'+c.playerId}>{c.name} · {c.playerName} ({c.gold} {tr('зм','gc')})</option>)}</select>{eligible&&<><small>{tr('Сила','Power')} {eligible.power} · {eligible.wage} {tr('зм/день','gc/day')}{eligible.price===0?' · '+tr('День уже оплачен','Day already paid'):''}</small><button type="button" data-npc-hire disabled={disabled||eligible.gold<eligible.price} onClick={()=>void employment({op:'hire',payerId:eligible.id,playerId:eligible.playerId,price:eligible.price})}>{tr('Нанять','Hire')} · {eligible.price} {tr('зм','gc')}</button></>}</div>}
    {addBattle&&<button type="button" disabled={disabled} data-npc-add-battle onClick={addBattle}>{tr('В текущую сцену боя','Add to current battle')}</button>}
  </details>}
 </article>;
}
