import {travelDay,type Day} from './crowsDay.ts'
export const palette=['#ff947b','#5ce5c0','#c8abff','#ffd06a','#86caff','#ff9fc6','#d5ec82','#e3c4a4']
export const kinds=['horse','pet','cart','boat','pack'] as const
export type Kind=typeof kinds[number]
export type Asset={id:string,name:string,holder:string,kind:Kind,catalogue?:string,creatureId?:string,mountSeats?:number,speed:number,seats:number,legacy?:boolean,typedPet?:boolean,quantity?:number}
export type StashHex={q:number,r:number}
export type Stash={id:string,name:string,owner:string,home?:boolean,location?:StashHex}
export type StashAction={op:'store',storeId:string,hero:string,name:string,location?:StashHex}
  | {op:'locate-store',storeId:string,location:StashHex}
export type Profile={id:string,away:boolean,wounds?:number,pace:number,load:number,limit:number,color:string}
export type Hero=Profile & {name:string,editable:boolean,gear:number,publicWalk?:number,unknownPace?:boolean}
export type Settings={manual:number,clock:boolean,visible:boolean,km:number}
export type Journey=Settings & {metric?:boolean,routeDelta?:number,calendarActive?:boolean,heroes:Hero[],assets:Asset[],stores:Stash[],master:boolean,day?:Day,weather?:string,steps:number,time?:string,segments:{terrain:string,factor:number,road?:boolean,exposed?:boolean,bridge?:boolean}[]}
export const defaults:Settings={manual:0,clock:false,visible:true,km:9.656064}
export function movementLabel(j:Journey,ru:boolean){
 const s=pace(j)
 if(j.day?.base!=null||j.day?.manualRange!=null||j.manual)return ru?'Вручную':'Manual'
 if(!s.active.length)return ru?'Нет героев':'No heroes'
 if(s.unknownPace)return ru?'Уточнить скорость':'Set walking speed'
 if(s.mounted){
  if(s.assets.some(a=>a.kind==='cart'&&a.seats))return ru?'Едем':'Riding'
  return ru?'Верхом':'Mounted'
 }
 if(s.day&&s.day.change<0)return ru?'Замедлены':'Slowed'
 return ru?'Пешком':'On foot'
}
export function pace(j:Journey){
 const active=j.heroes.filter(h=>!h.away)
 const assets=j.assets.filter(a=>active.some(h=>h.id===a.holder))
 const usable=assets.filter(a=>a.seats>0&&(a.kind==='horse'||a.kind==='cart'))
 const seats=usable.reduce((s,a)=>s+a.seats,0)
 const walking=active.map(h=>{
   const over=j.day?h.wounds??0:Math.max(0,h.load+h.gear-h.limit)
   return {...h,over,walk:h.publicWalk??Math.max(0,h.pace-over)}
 }).sort((a,b)=>a.walk-b.walk)
 const mounted=!!active.length && seats>=active.length
 const slow=Math.min(...usable.map(a=>a.speed))
 const auto=!active.length||!j.day&&j.segments.some(r=>r.terrain==='lake'||r.terrain==='sea')?0:mounted?slow:Math.min(walking[0].walk,slow)
 const unknownPace=Boolean(j.day&&!mounted&&walking.some(h=>h.unknownPace))
 const calculated=unknownPace?null:auto
 const day=j.day?travelDay(j,calculated):undefined
 const speed=day?day.base:j.manual||auto
 const km=Math.round(j.steps*j.km*100)/100
 const distance=(j.segments.length&&!j.manual?j.segments.reduce((sum,row)=>sum+row.factor*j.km,0):j.km*j.steps)/(j.metric?1:1.609344)
 const mins=!day&&speed&&km?Math.max(1,Math.round(distance*60/speed)):0
 const [hour,min]=(j.time||'0:0').split(':').map(Number)
 const end=hour*60+min+mins
 const arrival=j.time&&mins?[Math.floor(end/60)%24,end%60].map(n=>String(n).padStart(2,'0')).join(':'):''
 return {day,active,assets,seats,walking,mounted,auto,calculated,unknownPace,speed,km,mins,arrival,days:Math.floor(end/1440),slow}
}
