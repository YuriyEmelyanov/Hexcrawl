import type {Journey} from './expedition.ts';
import {procedureEffects,type Encounter} from './crowsProcedure.ts';

export type PartyDecision={kind:'encounters'|'camp'|'miasma'|'rest-request'|'route',count?:number};
export const unresolvedEncounter=(check:Encounter)=>!check.done&&!check.skipped&&!check.cancelled&&check.die>0&&check.die<=check.en;

// This is an affordance over authoritative GM projection, not a second
// encounter store. Guests must never derive even a hidden encounter count.
export function pendingPartyDecisions(j:Journey):PartyDecision[]{
 if(!j.master||!j.day||!j.procedure)return [];
 const p=j.procedure,phase=p.rest?.phase;
 if(phase==='event'){
  const check=p.rest?.eventIndex===undefined?undefined:p.checks[p.rest.eventIndex];
  return [{kind:'camp',...(check&&unresolvedEncounter(check)&&{count:1})}];
 }
 if(phase==='miasma'){
  const count=j.procedureCamp?.pendingMiasma?.length??0;
  return count?[{kind:'miasma',count}]:[];
 }
 const result:PartyDecision[]=[];
 const count=p.checks.filter(c=>c.kind==='travel'&&unresolvedEncounter(c)).length;
 if(count) result.push({kind:'encounters',count});
 if(phase==='draft')result.push({kind:'rest-request'});
 else if(j.steps>0&&!p.roles.some(r=>r.tier===undefined&&j.heroes.some(h=>h.id===r.hero&&!h.away))&&(j.navigation?.lost??(!j.day.spent&&procedureEffects(p,j.day.mode).lost)))result.push({kind:'route'});
 return result;
}
