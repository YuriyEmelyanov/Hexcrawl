import type {Journey} from './expedition.ts'
import {crowsWeatherAdjustment} from './vttWeather.ts'

export type Day = {
  mode:1|2|3
  base:number|null
  guide:number
  terrain:number
  current:-1|0|1
  boat:boolean
  spent:number
  allRoad:boolean
  crossed:boolean
  bridge:boolean
  manualRange:number|null
}
export const dawn:Day={mode:2,base:null,guide:0,terrain:0,current:0,boat:false,
  spent:0,allRoad:true,crossed:false,bridge:false,manualRange:null}

export function adjustment(speed:number){
  return speed<=3?-1:speed<=6?0:speed<=9?1:2
}

export function travelDay(j:Journey,calculated:number|null,mode=j.day!.mode) {
  const d=j.day!
  const base=d.base??calculated??0
  const {road,bridge,crossed,water,delta}=routeEffects(d,j.segments)
  const weather=crowsWeatherAdjustment(j.weather)
  const change=adjustment(base)
  const hasSpeed=d.base!==null||(calculated!==null&&j.heroes.some(h=>!h.away))
  const normal=hasSpeed?Math.max(0,mode+change+(j.routeDelta??delta)+d.guide+(j.roleGuide??0)+d.terrain+weather):0
  const ready=hasSpeed||d.manualRange!==null
  const total=d.manualRange??normal
  const left=Math.max(0,total-d.spent)
  const excess=Math.max(0,j.steps-left)
  return {base,change,mode,road,bridge,crossed,water,weather,normal,total,left,excess,
    miles:5*total,remaining:Math.max(0,left-j.steps),ready,en:Math.max(1,mode*2+(j.roleEncounterDelta??0)),
    after:{...d,spent:d.spent+j.steps,allRoad:road,crossed,bridge}}
}


export function routeEffects(d:Day,segments:Pick<Journey['segments'][number],'bridge'|'road'|'exposed'>[]){
  const road=(d.spent+segments.length)>0&&d.allRoad&&segments.every(s=>s.road)
  const bridge=d.bridge||segments.some(s=>s.bridge)
  const crossed=d.crossed||(!d.boat&&segments.some(s=>s.exposed))
  const water=Number(d.current===1)-Number(crossed||d.current===-1)
  return {road,bridge,crossed,water,delta:Number(road)+water}
}

// Dropping a late off-road leg can restore a road bonus on the retained path.
export function reachablePrefix(j:Journey,auto:number|null){
 if(!j.day||!j.master||!j.steps)return 0
 for(let n=j.steps;n>0;n--){
  if(!travelDay({...j,steps:n,segments:j.segments.slice(0,n)},auto).excess)return n
 }
 return 0
}
