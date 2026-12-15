import type {Asset,Hero,Journey} from './expedition'
import {pace} from './expedition'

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

export function TravelSign({j}:{j:Journey}){
 const s=pace(j)
 const kind=s.mounted?(s.assets.some(a=>a.kind==='cart'&&a.seats)?'cart':'horse'):
  s.walking[0]?.over?'loaded':'walk'
 return <span data-travel-sign={kind}><Crest kind={kind}/></span>
}

export function Company({heroes,gear,ru}:{heroes:Hero[],gear:Asset[],ru:boolean}){
 const grouped=heroes.length>5||gear.length>5
 const seats=gear.reduce((n,a)=>n+(['horse','cart'].includes(a.kind)?a.seats:0),0)
 const carts=gear.some(a=>a.kind==='cart'&&a.seats)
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
