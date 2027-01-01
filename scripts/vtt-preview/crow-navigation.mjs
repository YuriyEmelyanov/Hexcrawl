import {appendCrowRestEvent} from './crow-rest-chat.mjs';
import {lostDirection,privateGuideOnly} from '../../src/crowsNavigation.ts';
import {procedureEffects} from '../../src/crowsProcedure.ts';
import {routePositions,isProposedRoute} from './room.mjs';
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const pos=x=>x&&int(x.q,-1e7,1e7)&&int(x.r,-1e7,1e7);
const samePos=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
const sameRoute=(a,b)=>a?.length===b?.length&&a.every((d,i)=>d===b[i]);
const boundedRoute=r=>isProposedRoute(r)&&r.length<=128;
const reasons=['map','landmark','npc','gm','end','start','correction'];
const proposal=room=>room.state.proposedRoute??(room.state.proposal===null||room.state.proposal===undefined?[]:[room.state.proposal]);
export function validCrowNavigation(n){
 if(!n||typeof n.lost!=='boolean'||!int(n.sinceSerial,1,10000000)||n.reason!==undefined&&!reasons.includes(n.reason))return false;
 const r=n.recovery,p=n.plan;
 if(r!==undefined&&(!r||!int(r.serial,n.sinceSerial,10000000)||!id(r.hero)||!int(r.tier,1,3)||!Array.isArray(r.faces)||r.faces.length!==2||!r.faces.every(x=>int(x,1,10))||!int(r.total,-50,60)))return false;
 if(p!==undefined&&(!p||!n.lost||!int(p.basis,0,Number.MAX_SAFE_INTEGER)||!pos(p.origin)||!boundedRoute(p.requested)||!Array.isArray(p.faces)||p.faces.length!==p.requested.length||!p.faces.every(x=>int(x,1,6))||!boundedRoute(p.route)||p.route.length!==p.faces.length||!p.route.every((d,i)=>d===lostDirection(p.faces[i]))))return false;
 return true;
}
export function navigationFor(room){
 if(room.state.mapMode!=='crows'||!room.expedition)return undefined;
 const p=room.expedition.procedure;
 // Compatibility: a legacy current-day failed Guide roll is evidence of
 // Lost; an expired historical roll is not proof of unknown old adjudication.
 return room.expedition.navigation??(p&&procedureEffects(p,room.expedition.day?.mode??2).lost?{lost:true,sinceSerial:p.serial}:undefined);
}
export const withNavigation=(room,navigation)=>({...room,expedition:{...room.expedition,navigation}});
export function materializeNavigation(room){const n=navigationFor(room);return n&&!room.expedition.navigation?withNavigation(room,n):room;}
export function navigationalEffects(room,p,previewActive){
 const mode=room.expedition?.day?.mode??2;
 return procedureEffects(p,mode,previewActive,privateGuideOnly(navigationFor(room),p));
}
export function syncNavigationRoles(room,p,before){
 const nav=navigationFor(room);
 if(privateGuideOnly(nav,p))return room;
 const lost=procedureEffects(p,room.expedition.day?.mode??2).lost;
 // A historical failure cannot resurrect Lost after an explicit recovery.
 // Only a freshly committed failure (including a Ref tier correction) can.
 if(lost && !procedureEffects(before,room.expedition.day?.mode??2).lost && !nav?.lost){
  return withNavigation(room,{lost:true,sinceSerial:p.serial});
 }
 // A correction of the exact newly-failed result is allowed before any
 // departure, not a way to clear a persistent loss from an earlier day.
 if(!lost&&nav?.lost&&nav.sinceSerial===p.serial&&!room.expedition.day?.spent&&procedureEffects(before,room.expedition.day?.mode??2).lost){
  return withNavigation(room,{lost:false,sinceSerial:p.serial,reason:'correction'});
 }
 return room;
}
export function recoverNavigation(room,navigation,reason){
 const {plan:_plan,...current}=navigation;
 return withNavigation(room,{...current,lost:false,reason});
}
export function finishNavigationDay(room,p){
 room=materializeNavigation(room);
 const nav=navigationFor(room);
 // Only a day with actual travel can complete the Tier-II journey. Ordinary
 // nights otherwise retain the hidden state (including an interrupted rest).
 if(!room.dungeon&&nav?.lost&&nav.recovery?.serial===p.serial&&nav.recovery.tier===2&&room.expedition?.day?.spent>0)
  return recoverNavigation(room,nav,'end');
 return room;
}
export function currentNavigationPlan(room,navigation=navigationFor(room)){
 const plan=navigation?.plan;
 return plan&&navigation.lost&&plan.basis===(room.routeInputRevision??0)&&samePos(plan.origin,room.state.position)&&sameRoute(plan.requested,proposal(room))?plan:undefined;
}
export const actualRouteValid=(room,route)=>boundedRoute(route)&&!!room.state.position&&routePositions(room.state.position,route).every(p=>room.cells.has(p.q+','+p.r));
export function navigationView(room){
 const nav=navigationFor(room);
 if(!nav)return undefined;
 const {plan:_plan,...visible}=nav;
 const plan=currentNavigationPlan(room,nav);
 return {...visible,...(plan&&{plan:{...plan,valid:actualRouteValid(room,plan.route)}})};
}
export function planNavigation(room,random=Math.random){
 const nav=navigationFor(room),requested=proposal(room);
 if(!nav?.lost||!boundedRoute(requested)||!room.state.position)return null;
 if(currentNavigationPlan(room,nav))return room;
 const faces=requested.map(()=>1+Math.min(5,Math.floor(random()*6)));
 const staged=withNavigation(room,{...nav,plan:{basis:room.routeInputRevision??0,origin:{...room.state.position},requested:[...requested],faces,route:faces.map(lostDirection)}});
 return appendCrowRestEvent(staged,{kind:'roll',visibility:'gm',text:{ru:'Тайные направления · план пути',en:'Secret directions · travel plan'},rolls:faces.map(f=>({formula:'1d6',faces:[f],total:f}))});
}
export function clearNavigationPlan(room){
 const nav=navigationFor(room);
 if(!nav?.plan)return room;
 const {plan:_discard,...rest}=nav;
 return withNavigation(room,rest);
}
export function navigationForBackup(expedition){
 if(!expedition?.navigation?.plan)return expedition;
 const {plan:_plan,...navigation}=expedition.navigation;
 return {...expedition,navigation};
}
