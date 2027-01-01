import {useState,useRef} from 'react';
import {Crest,Portrait} from './PartyMarks';
import {localCrowStock,displayedRationAmount,formatRationAmount} from '../scripts/vtt-preview/crow-packing.mjs';
import {crowsPetCatalog,crowsVehicleCatalog} from './crowsTransport';
import type {RosterView,RosterAction} from './vttRosterPanel.mjs';
import type {Journey,Hero} from './expedition';

type Command=RosterAction extends infer A ? A extends {requestId:string}?Omit<A,'requestId'>:never:never;
export type RosterSend=(action:RosterAction)=>Promise<boolean|undefined>;
type Props={roster:RosterView,j:Journey,ru:boolean,disabled:boolean,send:RosterSend,focus?:string,select:(id:string)=>void};
const target=(row:RosterView['members'][number])=>row.petId??row.vehicleId;
export function transportName(roster:RosterView,id:string,ru:boolean){const p=roster.pets?.find(x=>x.id===id);const v=roster.vehicles.find(x=>x.id===id);return p?(p.label||crowsPetCatalog[p.type].name[ru?'ru':'en']):v?(v.label||crowsVehicleCatalog[v.type].name[ru?'ru':'en']):'';}
export function ridingLabel(roster:RosterView,hero:Hero,ru:boolean,j?:Journey){const a=roster.members.find(x=>x.heroId===hero.id);const name=a&&target(a)?transportName(roster,target(a)!,ru):'';const mode=j?.crowTravel?.assignments.find(x=>x.id===hero.id)?.mode;return name?`${name}${a?.mode==='driver'?(ru?' · управляет':' · driving'):''}`:hero.away?'':mode==='mount'?(ru?'Верхом':'Mounted'):mode==='vehicle'?(ru?'Едет':'Riding'):ru?'Пешком':'On foot';}
export function transportIcon(roster:RosterView,id:string){const p=roster.pets?.find(x=>x.id===id);const v=roster.vehicles.find(x=>x.id===id);return p?(p.mountable||p.vehicleId?'horse':'pet'):v&&'draftUnits'in crowsVehicleCatalog[v.type]?'cart':'boat';}
export function activeTransport(roster:RosterView,j:Journey){return [...(roster.pets??[]).filter(p=>j.heroes.some(h=>h.id===p.heroId&&!h.away)&&(!('ordinary' in crowsPetCatalog[p.type])||roster.cargo.some(load=>load.petId===p.id))),...roster.vehicles.filter(v=>!v.parked&&(!v.ownerId||j.heroes.some(h=>h.id===v.ownerId&&!h.away)))];}
export function CrowsTransportPanel({roster,j,ru,disabled,send,focus,select}:Props){
 const t=(r:string,e:string)=>ru?r:e, master=roster.passengerSlots!==undefined;
 const [editor,setEditor]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[entryId,setEntry]=useState('');
 const pending=useRef<{key:string,id:string}>();
 const name=(id:string)=>transportName(roster,id,ru),heroName=(id:string)=>j.heroes.find(h=>h.id===id)?.name??t('Запас','Stock');
 const pets=roster.pets??[],all=activeTransport(roster,j),vehicles=roster.vehicles.filter(v=>all.some(a=>a.id===v.id));
 const member=j.heroes.find(h=>h.id===focus&&h.editable&&!h.away);
 const assignment=member&&roster.members.find(a=>a.heroId===member.id);
 const loads=(id:string)=>roster.cargo.filter(a=>a.petId===id||a.vehicleId===id);
 const source=(id:string)=>roster.cargoStock.find(a=>a.id===id);
 // Only carried stock of heroes physically travelling with the party can
 // be loaded or unloaded from this panel. Stored/away stock belongs to its
 // own character or stash interface, regardless of controller permissions.
 const editableHere=(id:string|undefined)=>(id==='shared'&&!j.localStashes)||j.heroes.some(h=>h.id===id&&h.editable&&!h.away);
 const cargoStockHere=roster.cargoStock.filter(s=>{
  if(s.quantity<=0||!editableHere(s.holder))return false;
  const previous=roster.cargo.find(l=>l.entryId===s.id);
  if(!previous)return true;
  if(previous.petId)return pets.some(p=>p.id===previous.petId&&editableHere(p.heroId)&&all.some(a=>a.id===p.id));
  return vehicles.some(v=>v.id===previous.vehicleId);
 });
 const cargoLabel=(load:RosterView['cargo'][number])=>{const row=source(load.entryId);return row?`${localCrowStock(row,ru)} ×${formatRationAmount(displayedRationAmount({quantity:load.quantity,rationUnits:row.rationUnits?.slice(-load.quantity)}))} · ${heroName(row.holder??'')}`:''};
 async function act(a:Command){if(busy||disabled)return;const key=JSON.stringify(a),requestId=pending.current?.key===key?pending.current.id:crypto.randomUUID();pending.current={key,id:requestId};setBusy(true);setError('');try{if(await send({...a,requestId} as RosterAction)){pending.current=undefined;setEditor('');setEntry('');}else {const v=a.kind==='roster-set-member'&&roster.vehicles.find(v=>v.id===a.vehicleId);setError(v&&v.overloaded?t('Сначала устраните перегруз.','Reduce the load before boarding.'):v&&v.unavailable?t('Транспорт недоступен.','Vehicle unavailable.'):v&&'draftUnits'in crowsVehicleCatalog[v.type]&&v.speed===undefined?t('Нужна упряжь','Needs a draft team'):v&&a.kind==='roster-set-member'&&a.mode==='passenger'&&v.freeSeats===0?t('Свободных мест нет.','No seats available.'):v&&a.kind==='roster-set-member'&&a.mode==='driver'&&v.driverOccupied?t('Место управляющего занято.','The driver position is occupied.'):t('Изменение не принято. Проверьте доступ, нагрузку и места.','Change rejected. Check access, load and seats.'));}}catch{setError(t('Изменение не подтверждено.','Change not confirmed.'));}finally{setBusy(false);}}
 const blocked=busy||disabled;
 // Preserve the current quantity and packing. Only offer destinations whose
 // known capacity permits this complete load; authoritative roster checks still
 // validate ownership, current inventory and the final passenger load.
 const cargoTargets=(load:RosterView['cargo'][number],from:string)=>{
  const stock=cargoStockHere.find(s=>s.id===load.entryId);
  if(!stock||load.quantity>stock.quantity)return [];
  const slots=Math.ceil(Math.min(load.quantity,stock.quantity)/load.stackSize)*load.slotsPerStack;
  return all.filter(item=>item.id!==from).flatMap(item=>{
   const pet=pets.find(p=>p.id===item.id),v=vehicles.find(x=>x.id===item.id);
   if(pet)return pet.stamina>0&&pet.freeSlots>=slots&&editableHere(pet.heroId)?[{id:pet.id,pet:true}]:[];
   return v&&!v.unavailable&&v.cargoSlots!==undefined&&v.passengers!==undefined&&roster.passengerSlots!==undefined&&
     crowsVehicleCatalog[v.type].slots-v.cargoSlots-v.passengers*roster.passengerSlots>=slots?[{id:v.id,pet:false}]:[];
  });
 };
 const edit=(key:string)=>{setEditor(editor===key?'':key);setEntry('');setError('');};
 const detail=(id:string)=>{select(id);setEditor('');setEntry('');setError('');};
 const cargoEditor=(id:string)=>{const eligible=cargoStockHere;const selected=eligible.find(s=>s.id===entryId)??eligible[0];const old=selected&&roster.cargo.find(l=>l.entryId===selected.id);const typePet=pets.some(p=>p.id===id);if(!selected)return null;return <form key={id+selected.id} data-vtt-roster-cargo onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void act({kind:'roster-set-cargo',entryId:selected.id,...(typePet?{petId:id}:{vehicleId:id}),quantity:Number(f.get('quantity')),stackSize:Number(f.get('stack')),slotsPerStack:Number(f.get('slots'))});}}>
 <label>{t('Из запаса','From stock')}<select aria-label={t('Запас','Stock')} value={selected.id} onChange={e=>setEntry(e.currentTarget.value)}>{eligible.map(s=><option key={s.id} value={s.id}>{localCrowStock(s,ru)} ×{s.quantity} · {heroName(s.holder??'')}{roster.cargo.some(l=>l.entryId===s.id)?' → '+name(roster.cargo.find(l=>l.entryId===s.id)!.petId??roster.cargo.find(l=>l.entryId===s.id)!.vehicleId??''):''}</option>)}</select></label>
 <label>{t('Количество','Quantity')}<input name="quantity" type="number" min="1" max={selected.quantity} required defaultValue={old?.quantity??selected.quantity}/></label>
 <details open={old?.slotsPerStack===undefined&&selected.slotsPerStack===undefined?true:undefined}><summary>{t('Укладка','Packing')}</summary><label>{t('В стопке','Units per stack')}<input name="stack" type="number" required min="1" defaultValue={old?.stackSize??selected.stackSize??1}/></label><label>{t('Слотов на стопку','Slots per stack')}<input name="slots" type="number" required min="1" defaultValue={old?.slotsPerStack??selected.slotsPerStack??''}/></label></details>
 <button className="jr-submit" disabled={blocked}>{t('Положить сюда','Load here')}</button></form>};
 return <section className="jr-transport" data-vtt-roster>
 {error&&<small role="alert" className="jr-transport-alert">{error}</small>}
 {member&&<div className="jr-transport-edit vtt-roster-member"><label>{member.name}<select data-roster-hero={member.id} aria-label={member.name} disabled={blocked} value={target(assignment??{heroId:member.id,mode:'foot'})?`${assignment!.mode}:${target(assignment!)}`:assignment?.mode??'foot'} onChange={e=>{const [mode,id]=e.currentTarget.value.split(':');void act({kind:'roster-set-member',heroId:member.id,mode:mode as RosterView['members'][number]['mode'],...(mode==='mount'?{petId:id}:id?{vehicleId:id}:{})});}}><option value="foot">{t('Пешком','On foot')}</option><option value="unassigned">{t('Без назначения','Unassigned')}</option>{vehicles.flatMap(v=>[<option key={v.id+'d'} value={'driver:'+v.id}>{name(v.id)} · {t('Управлять','Drive')}</option>,<option key={v.id+'p'} value={'passenger:'+v.id}>{name(v.id)} · {t('Пассажир','Passenger')}</option>])}{pets.filter(p=>p.heroId===member.id&&(p.mountable||p.id===assignment?.petId)).map(p=><option key={p.id} value={'mount:'+p.id}>{t('Верхом','Ride')} · {name(p.id)}</option>)}</select></label></div>}
 {all.map(item=>{const pet=pets.find(p=>p.id===item.id),v=vehicles.find(x=>x.id===item.id),riders=roster.members.filter(a=>target(a)===item.id),draft=pets.filter(p=>p.vehicleId===item.id),cargo=loads(item.id),active=focus===item.id;
 const warnings=v?.overloaded?t('Перегруз','Overloaded')+(v.overloadSlots?' · '+v.overloadSlots:''):v?.unavailable||pet?.stamina===0?t('Недоступен','Unavailable'):v&&!('speed'in crowsVehicleCatalog[v.type])&&v.speed===undefined?t('Нужна упряжь','Needs draft team'):v?.freeSeats===0?t('Нет свободных мест','No seats available'):'';
 return <article className="jr-carrier" key={item.id} data-carrier={item.id}>
 <button type="button" className="jr-carrier-heading" aria-expanded={active} onClick={()=>detail(active?'':item.id)}><Crest kind={transportIcon(roster,item.id)} color={pet?j.heroes.find(h=>h.id===pet.heroId)?.color:undefined}/><span><b>{name(item.id)}</b>{pet&&(!riders.some(a=>a.heroId===pet.heroId)||pet.vehicleId)&&<small>{!riders.some(a=>a.heroId===pet.heroId)&&heroName(pet.heroId)}{pet.vehicleId?' · '+t('Упряжь','Harness')+' '+name(pet.vehicleId):''}</small>}{riders.length>0&&<small className="jr-carrier-riders">{riders.map(a=>{const h=j.heroes.find(h=>h.id===a.heroId);return <span key={a.heroId}>{h&&<Portrait hero={h}/>} {heroName(a.heroId)}{a.mode==='driver'?' ('+t('управляет','driving')+')':''}</span>})}</small>}{draft.length>0&&<small>{t('Упряжь','Harness')} · {draft.map(p=>name(p.id)).join(', ')}</small>}{!active&&cargo.map(a=><small key={a.entryId}>{cargoLabel(a)}</small>)}{v?.cargoSlots!==undefined&&v.cargoSlots>0&&!cargo.length&&<small>{t('Груз','Cargo')} · {v.cargoSlots} {t('сл.','slots')}</small>}{warnings&&<small role="status" className="jr-transport-alert">{warnings}</small>}</span><span>›</span></button>
 {active&&<div className="jr-transport-edit">
 {v&&<small>{v.freeSeats!==undefined&&`${t('Свободных мест','Seats available')} ${v.freeSeats}`} {v.speed!==undefined&&` · ${t('Скорость','Speed')} ${v.speed}`}</small>}
 {pet&&<small>{t('Свободных слотов','Free slots')} {pet.freeSlots} · {t('Выносливость','Stamina')} {pet.stamina}/{crowsPetCatalog[pet.type].stamina}</small>}
 {cargo.map(a=>{const targets=cargoTargets(a,item.id),editable=cargoStockHere.some(s=>s.id===a.entryId);return <div key={a.entryId} className="jr-cargo-actions"><span>{cargoLabel(a)}</span>{targets.length>0&&<select aria-label={t('Переложить груз: ','Move cargo: ')+cargoLabel(a)} disabled={blocked} value="" onChange={e=>{const d=targets.find(x=>x.id===e.target.value);if(d)void act({kind:'roster-set-cargo',entryId:a.entryId,...(d.pet?{petId:d.id}:{vehicleId:d.id}),quantity:a.quantity,stackSize:a.stackSize,slotsPerStack:a.slotsPerStack});}}><option value="">{t('Переложить в…','Move to…')}</option>{targets.map(d=><option key={d.id} value={d.id}>{name(d.id)}</option>)}</select>}{editable&&<><button disabled={blocked} onClick={()=>{setEntry(a.entryId);setEditor('cargo');}}>{t('Изменить','Edit')}</button><button disabled={blocked} onClick={()=>void act({kind:'roster-set-cargo',entryId:a.entryId,vehicleId:null})}>{t('Снять','Unload')}</button></>}</div>})}
 {cargoStockHere.length>0&&(!pet||editableHere(pet.heroId))&&<button onClick={()=>edit('cargo')}>{editor==='cargo'?t('Отмена','Cancel'):t('+ Груз','+ Cargo')}</button>}{editor==='cargo'&&(!pet||editableHere(pet.heroId))&&cargoEditor(item.id)}
 {master&&pet&&'draftSlots'in crowsPetCatalog[pet.type]&&vehicles.some(x=>'draftUnits'in crowsVehicleCatalog[x.type])&&<label>{t('Упряжь','Harness')}<select aria-label={t('Упряжь','Harness')+' · '+name(item.id)} disabled={blocked} value={pet.vehicleId??''} onChange={e=>void act({kind:'roster-set-harness',petId:pet.id,vehicleId:e.currentTarget.value||null})}><option value="">{t('Без упряжи','Unhitched')}</option>{vehicles.filter(x=>'draftUnits'in crowsVehicleCatalog[x.type]).map(x=><option key={x.id} value={x.id}>{name(x.id)}</option>)}</select></label>}
 {master&&<><button onClick={()=>edit('settings')}>{t('Настройки','Settings')}</button>{editor==='settings'&&<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void act(pet?{kind:'roster-set-pet-stamina',petId:pet.id,stamina:Number(f.get('stamina'))}:{kind:'roster-set-vehicle-stamina',vehicleId:item.id,stamina:Number(f.get('stamina'))});}}><label>{t('Выносливость','Stamina')}<input type="number" required name="stamina" min="0" max={pet?crowsPetCatalog[pet.type].stamina:crowsVehicleCatalog[v!.type].stamina} defaultValue={pet?.stamina??v?.stamina??0}/></label><button disabled={blocked}>{t('Сохранить','Save')}</button></form>}{editor==='settings'&&v&&<form onSubmit={e=>{e.preventDefault();void act({kind:'roster-set-passenger-slots',passengerSlots:Number(new FormData(e.currentTarget).get('cost'))});}}><label>{t('Слотов на пассажира (решение мастера)','Slots per passenger (GM ruling)')}<input type="number" name="cost" min="1" required defaultValue={roster.passengerSlots}/></label><button disabled={blocked}>{t('Сохранить','Save')}</button></form>}{editor==='settings'&&v&&<form onSubmit={e=>{e.preventDefault();void act({kind:'roster-rename-vehicle',vehicleId:v.id,label:String(new FormData(e.currentTarget).get('name'))});}}><input name="name" aria-label={t('Название транспорта','Vehicle name')} maxLength={80} defaultValue={v.label}/><button disabled={blocked}>{t('Переименовать','Rename')}</button></form>}</>}
 </div>}
 </article>})}

 </section>
}
