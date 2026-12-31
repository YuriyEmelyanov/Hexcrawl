import type {Asset,Hero,Journey} from './expedition'
import {pace} from './expedition'
import {miasmaLabel,miasmaPairs} from './crowsMiasma'
import {heroAvatarSource} from '../scripts/vtt-preview/hero-identity.mjs'

// Ink silhouettes. Cut-outs stay transparent on both the map and the sheet.
export function Crest({kind,color}:{kind:string,color?:string}){
 const path=kind==='horse'
 ?'M2 23 5 17 4 14 8 10 5 11 10 5 15 5 16 1 18 5 21 2 20 9 23 16 21 19 18 18 16 14 13 13 13 17 17 23ZM9 8 5 16 10 12 13 7ZM17 9l2 2-2 1zM14 15 19 17 18 15Z'
 :kind==='cart'?'M1 3h3l2 4h17l-3 9H6ZM11 20a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 20a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
 :kind==='boat'?'M1 15h22l-5 6H6ZM11 2v11H3ZM13 4l8 9h-8Z'
 :kind==='pet'?'M3 3 9 7 15 7 21 3 20 15 12 22 4 15ZM6 10l4 2-2 1ZM18 10l-4 2 2 1Z'
 :kind==='loaded'?'M17 1a3 3 0 1 0 .1 6A3 3 0 0 0 17 1ZM2 12 5 2 12 4 9 14ZM13 6 17 8 18 12 22 13 21 15 16 14 15 12 14 16 18 22 14 23 11 18 7 23 3 22 9 16Z'
 :kind==='walk'?'M14 1a3 3 0 1 0 .1 6A3 3 0 0 0 14 1ZM11 7 7 9 4 15 6 16 9 12 10 12 9 16 4 22 8 23 13 17 16 21 16 23 20 23 19 18 14 14 15 11 17 14 22 14 22 12 18 11 16 8Z'
 :'M2 23Q3 19 8 18L6 12 2 11 4 9Q5 3 11 3L12 0 14 3Q19 4 20 9L23 11 18 12 16 18Q21 19 22 23ZM7 11 10 16 11 13 14 13 15 16 18 11ZM5 9 17 8 9 7 12 4 8 5ZM8 18 12 22 16 18 12 20Z'
 return <svg aria-hidden="true" style={{color}} viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d={path}/></svg>
}

const rolePaths={none:'M12 5v14M5 12h14',support:'M3 11h18M12 2v20M3 7l4 4-4 4M21 7l-4 4 4 4',guide:'M12 2 21 21 12 16 3 21Z M12 2v14',scout:'M2 12Q12 1 22 12Q12 23 2 12ZM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8',tracker:'M8 3Q4 3 4 9L6 13 10 12 12 7Q12 3 8 3ZM16 11Q12 11 12 17L14 21 18 20 20 15Q20 11 16 11Z'};
export function roleLabel(hero:Hero,ru:boolean){if(hero.roleRequired===false&&(!hero.roleGroup||hero.roleGroup==='none'))return ru?'Роль необязательна':'Role optional';return ({none:['Без роли','No role'],support:['Помощник','Supporter'],guide:['Проводник','Guide'],scout:['Разведчик','Scout'],tracker:['Следопыт','Tracker']}[hero.roleGroup??'none'])[ru?0:1]}
export function roleOutcome(hero:Hero,ru:boolean){return hero.roleOutcome==='hidden'?(ru?'проверено':'checked'):hero.roleOutcome==='safe'?(ru?'без броска':'no roll'):typeof hero.roleOutcome==='number'?['','I','II','III'][hero.roleOutcome]:''}
export function RoleOutcome({hero}:{hero:Hero}){return hero.roleOutcome!==undefined?<span className="jr-role-outcome">{hero.roleOutcome==='safe'||hero.roleOutcome==='hidden'?'✓':roleOutcome(hero,false)}</span>:null}
export function RoleMark({hero}:{hero:Hero}){return <svg aria-hidden="true" viewBox="0 0 24 24"><path d={rolePaths[hero.roleGroup??'none']} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round"/></svg>}
export function Portrait({hero}:{hero:Hero}){return <img className="jr-portrait" src={hero.avatar??heroAvatarSource(hero)} alt="" draggable={false}/>}
function compactRoleEffect(effect:string){
 const hex=effect.match(/([+−-]\d+)\s*(?:гекс|hex)/i),en=effect.match(/(?:EN(?: пути| лагеря)?\s*([+−-]\d+)|([+−-]\d+)\s*EN)/i);
 if(hex)return hex[1]+'⬡';
 if(en)return (en[1]??en[2])+'EN';
 if(/проверка|encounter check/i.test(effect))return '+1⚄';
 if(/сокровище|treasure/i.test(effect))return '◇';
 if(/рацион/i.test(effect))return 'Еда';
 if(/ration/i.test(effect))return 'Food';
 return effect.length>8?'✓':effect;
}
export function CrueltyMark({stats,ru,compact=false}:{stats?:NonNullable<Journey['procedureStats']>[number],ru:boolean,compact?:boolean}){
 if(stats?.cruelty===undefined)return null;
 const effects=miasmaPairs(stats).map(p=>miasmaLabel(p,ru));
 const label=(ru?'Жестокость: ':'Cruelty: ')+stats.cruelty+(effects.length?' · '+effects.join(', '):'');
 return <span className={'jr-cruelty'+(stats.cruelty>0?' jr-cruelty-active':'')} data-party-cruelty={stats.cruelty} title={label} aria-label={label}>{compact?(ru?'Ж':'C'):ru?'Жестокость':'Cruelty'} {stats.cruelty}</span>
}
export function RoleTokens({heroes,ru,disabled,camping,restActivities,restLabel,roleEffect,stats,edit,overflow}:{heroes:Hero[],ru:boolean,disabled:boolean,camping:boolean,restActivities?:Record<string,string>,restLabel?:(id:string)=>string,roleEffect?:(hero:Hero)=>string,stats?:Journey['procedureStats'],edit:(id:string)=>void,overflow:()=>void}){
 const limit=heroes.length>4?3:4;
 const activityMark:Record<string,string>={none:'+',watch:'◉',goodSleep:'☾',repair:'⌁',tend:'✚',seclude:'◇',manual:'·',heal:'·'};
 return <span className="jr-role-tokens" data-lane="party">{heroes.slice(0,limit).map(hero=>{
  const ownRest=restActivities&&Object.prototype.hasOwnProperty.call(restActivities,hero.id),activity=restActivities?.[hero.id];
  const effect=!camping&&!restActivities?roleEffect?.(hero):'';
  const caption=camping||restActivities&&!ownRest?hero.name:restActivities?hero.name+' · '+restLabel?.(hero.id):hero.name+' · '+roleLabel(hero,ru)+(roleOutcome(hero,ru)?' · '+roleOutcome(hero,ru):'');
  return <button type="button" className="jr-role-token" data-party-role={hero.id} key={hero.id}
   data-party-rest-activity={ownRest?activity:undefined} title={caption+(effect?' · '+effect:'')} aria-label={caption}
   disabled={camping||disabled||!hero.editable||!!restActivities&&!ownRest} onClick={()=>edit(hero.id)}>
   <Portrait hero={hero}/>
   {!camping&&(restActivities?ownRest&&<span className="jr-role-badge" aria-hidden="true">{activityMark[activity??'none']??'·'}</span>:<><span className="jr-role-badge"><RoleMark hero={hero}/></span>{effect?<small className="jr-role-effect" data-party-role-effect title={effect}>{compactRoleEffect(effect)}</small>:<RoleOutcome hero={hero}/>}</>)}
   <CrueltyMark stats={stats?.find(x=>x.id===hero.id)} ru={ru} compact/>
  </button>
 })}{heroes.length>limit&&<button type="button" className="jr-role-overflow" aria-label={(ru?'Остальные участники: ':'Other members: ')+(heroes.length-limit)} onClick={overflow}>+{heroes.length-limit}</button>}</span>
}
export function CampMark(){return <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 21 12 3 22 21ZM12 3v18M6 21l6-9 6 9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/></svg>}
export function TravelSign({j}:{j:Journey}){
 const s=pace(j)
 const kind=s.mounted?(s.vehicleTravel||s.assets.some(a=>a.kind==='cart'&&a.seats)?'cart':'horse'):
  s.walking[0]?.over?'loaded':'walk'
 return <span data-travel-sign={kind}><Crest kind={kind}/></span>
}

export function Company({heroes,gear,ru}:{heroes:Hero[],gear:Asset[],ru:boolean}){
 const grouped=heroes.length>5||gear.length>5
 const seats=gear.reduce((n,a)=>n+(['horse','cart'].includes(a.kind)?a.seats:0),0)
 const carts=gear.some(a=>a.kind==='cart'&&a.seats)
 // The sheet-based Classic party already has public, validated portraits.
 // Keep the entire legacy button actionable; no nested role controls.
 if(heroes.some(h=>h.avatar)){
  const heroLimit=heroes.length>4?3:4,gearLimit=gear.length>4?3:4;
  return <span className="jr-company jr-classic-portraits">
   <span className="jr-lane" data-lane="party">{heroes.slice(0,heroLimit).map(h=><span key={h.id} title={h.name}><Portrait hero={h}/></span>)}
    {heroes.length>heroLimit&&<span className="jr-count-overflow" title={ru?'Остальные участники':'Other members'}>+{heroes.length-heroLimit}</span>}</span>
   {!!gear.length&&<span className="jr-lane" data-lane="gear">{gear.slice(0,gearLimit).map(x=><span key={x.id} title={x.name}><Crest kind={x.kind} color={heroes.find(h=>h.id===x.holder)?.color}/></span>)}
    {gear.length>gearLimit&&<span className="jr-count-overflow" title={ru?'Остальное снаряжение':'Other equipment'}>+{gear.length-gearLimit}</span>}</span>}
   {grouped&&seats>0&&<span className="jr-seat-label" title={ru?'Мест в транспорте':'Transport seats'}>{ru?'Мест':'Seats'} {seats}</span>}
  </span>
 }
 if(grouped)return <span className="jr-tally" data-tally>
  <span title={ru?'В пути':'Travelling'}><Crest kind="hero"/>{heroes.length}</span>
  <span title={ru?'Мест в транспорте':'Transport seats'}>{carts?<span className="jr-seat-label">{ru?'Мест':'Seats'}</span>:<Crest kind="horse"/>}{seats}</span>
 </span>
 return <span className="jr-company">
 <span className="jr-lane" data-lane="party">{heroes.map(h=><span key={h.id} title={h.name}><Crest kind="hero" color={h.color}/></span>)}</span>
 {!!gear.length&&<span className="jr-lane" data-lane="gear">{gear.map(x=><span key={x.id} title={x.name}><Crest kind={x.kind} color={heroes.find(h=>h.id===x.holder)?.color}/></span>)}</span>}
 </span>
}

export function Ridge(){
 return <svg className="jr-ridge" viewBox="0 0 180 56" aria-hidden="true">
 <g fill="none" stroke="currentColor" strokeWidth="1">
 <circle cx="121" cy="27" r="13"/>
 {Array.from({length:23},(_,i)=><path key={i} transform={'rotate('+i*10+' 121 27)'} d={i%2?'M96 27h10':'M101 27h5'}/>)}
 </g>
 <path fill="var(--ink-surface)" stroke="currentColor" d="M5 53 35 40 48 42 79 12 89 24 94 22 119 42 144 25 162 42 180 50V60H5"/>
 <path fill="currentColor" d="M9 52 36 42 27 48 48 44 79 12 74 25 70 24 61 39 75 29 69 40 87 27 79 14 91 30 94 24 117 42 143 26 132 40 144 34 137 44 155 39 180 51 149 47 128 52 110 46 95 52 67 46 30 54Z"/>
 <path fill="none" stroke="var(--ink-surface)" d="m51 45 12-10-6 9 10-7m8 6 13-11-8 10 12-10-6 9 9-6-4 7 8-4m21 6 15-9-10 10 9-5"/>
 <g fill="currentColor">{[16,24,34,11,19,30,44,32,55].map((h,i)=><path key={i} transform={'translate('+(i<4?8+i*12:120+(i-4)*12)+' 55) scale('+h/48+')'} d="M-1 0v-7l-10 3 6-10-5 2 6-11-4 2 6-13-3 2 5-16 5 16-3-2 6 13-4-2 6 11-5-2 6 10-10-3v7Z"/>)}</g>
 </svg>
}
