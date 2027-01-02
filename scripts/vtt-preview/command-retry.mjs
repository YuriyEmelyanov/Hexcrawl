// Reissue only a definitive stale-revision rejection and only when the
// input's own authority, target and lifecycle are unchanged. The host still
// compares the newly supplied revision and performs its normal validation.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const role=(j,id)=>(j?.procedure?.roles??j?.procedureRoles??[]).find(r=>r.hero===id);
const serial=j=>j?.procedure?.serial??j?.procedureSerial;
const locked=j=>j?.procedure?j.procedure.checks.length>0||j.procedure.roles.some(r=>r.tier!==undefined):j?.procedureLocked;
const assignmentLocked=(j,id)=>!!(j?.day?.spent||role(j,id)?.tier!==undefined||j?.heroes?.find(h=>h.id===id)?.roleCommitted||(j?.procedure?j.procedure.checks.length:j?.procedureLocked&&!j?.procedureRoleOpen));
const active=(j,id)=>j?.heroes?.find(h=>h.id===id&&!h.away);
const roleValue=(r)=>r&&{hero:r.hero,task:r.task,stat:r.stat,targets:r.targets??[],targetText:r.targetText??'',modifier:r.modifier??0,edge:r.edge??0};
const roleStateValue=r=>r&&{...roleValue(r),...(r.roleRequestId&&{roleRequestId:r.roleRequestId}),...(r.thisWayIntent&&{thisWayIntent:true}),...(r.roleChoice&&{roleChoice:r.roleChoice}),...(r.roleChoiceWaiting&&{roleChoiceWaiting:true}),...(r.task==='track'&&{trackRequestId:r.trackRequestId,trackApproval:r.trackApproval})};

export const isCrowTrackCommand=a=>a?.kind==='expedition'&&['crow-track-approval','crow-track-plan','crow-track-done'].includes(a.op);
export function canRetryCrowTrack(a,before,after){
 if(!isCrowTrackCommand(a)||before?.master!==true||after?.master!==true||serial(before)!==a.serial||serial(after)!==a.serial||before.dungeonInside||after.dungeonInside||!active(before,a.hero)?.editable||!active(after,a.hero)?.editable||!same(role(before,a.hero),role(after,a.hero))||!same(before.procedure?.rest,after.procedure?.rest)||before.procedureRestBasis!==after.procedureRestBasis||!same(before.day,after.day))return false;
 const current=role(before,a.hero);if(!current||current.task!=='track'||a.trackRequestId!==current.trackRequestId)return false;
 if(a.op==='crow-track-approval')return a.targetText===current.targetText&&!before.procedure?.rest&&!after.procedure?.rest&&!before.day?.spent&&!after.day?.spent&&!before.procedure?.checks.length&&!after.procedure?.checks.length;
 return a.planId===current.trackEncounter?.id&&same(before.trackPosition,after.trackPosition)&&same(before.trackOptions,after.trackOptions)&&!['event','miasma'].includes(after.procedure?.rest?.phase);
}
export function isCrowRoleCommand(a){
 return a?.kind==='expedition'&&a.op==='crow-role';
}
// The public map and private hero projection arrive independently. If the
// player already saw the new weather when choosing an assignment, the
// exact displayed route basis is the context of that click (not the older
// hero projection). A later or unseen change must still reject the retry.
function displayedWeatherBasis(before,after,observed){
 return before?.master===false&&after?.master===false&&Number.isSafeInteger(observed?.routeBasis)&&
  Number.isSafeInteger(before.procedureRestBasis)&&before.procedureRestBasis<observed.routeBasis&&
  after.procedureRestBasis===observed.routeBasis&&before.weather!==after.weather&&
  after.weather===observed.weather&&before.steps===after.steps&&same(before.day,after.day);
}
function sameRoleContext(a,before,after,observed){
 if(!isCrowRoleCommand(a)||serial(before)!==a.serial||serial(after)!==a.serial||assignmentLocked(before,a.hero)||assignmentLocked(after,a.hero)||
    before?.master!==after?.master||before?.dungeonInside||after?.dungeonInside||
    (before?.procedureRestBasis!==after?.procedureRestBasis&&!displayedWeatherBasis(before,after,observed))||
    !same(before?.procedure?.rest??before?.procedureRest,after?.procedure?.rest??after?.procedureRest)||
    !active(before,a.hero)?.editable||!active(after,a.hero)?.editable)return false;
 // An assignment may target other active party members, but never changes
 // the target's sheet. The recipient list must still exist in the new view.
 return (a.targets??[]).every(id=>Boolean(active(before,id)&&active(after,id)&&(a.task!=='supportAll'||!active(before,id).roleCommitted&&!active(after,id).roleCommitted)));
}
export function canRetryCrowRole(a,before,after,observed){
 return sameRoleContext(a,before,after,observed)&&same(roleStateValue(role(before,a.hero)),roleStateValue(role(after,a.hero)));
}
// Another authorized tab/controller may already have saved the exact intended
// assignment. After a definitive stale reply, that is a successful no-op,
// never a reason to overwrite a different current role or repeat a roll.
export function crowRoleSatisfied(a,before,after,observed){
 if(!sameRoleContext(a,before,after,observed))return false;
 const intended=a.task==='none'?undefined:roleValue({...a,modifier:before.master?a.modifier:0,edge:before.master?a.edge:0});
 return same(intended,roleValue(role(after,a.hero)));
}

// The GM's inline ± travel encounter adjustment is an absolute one-step
// write. Unresolved role submissions do not change that intent; a different
// adjustment, day, resolved roll, position, proposal, or rest does.
export const isCrowTravelAdjustment=a=>a?.kind==='expedition'&&a.op==='crow-adjust'&&a.field==='adjustTravel'&&
 Number.isSafeInteger(a.value)&&a.value>=-10&&a.value<=10;
export function canRetryCrowTravelAdjustment(a,before,after,master){
 const old=before?.expedition,fresh=after?.expedition,p=old?.procedure,q=fresh?.procedure;
 if(!isCrowTravelAdjustment(a)||!master||old?.master!==true||fresh?.master!==true||
  before.mapMode!=='crows'||after.mapMode!=='crows'||before.mapVersion!==after.mapVersion||
  before.dungeonInside||after.dungeonInside||old.dungeonInside||fresh.dungeonInside||
  !Number.isSafeInteger(before.routeBasis)||before.routeBasis!==after.routeBasis||
  !sameHex(before.position,after.position)||!same(route(before),route(after))||before.rotated!==after.rotated||
  before.villageVisitBasis!==after.villageVisitBasis||!same(before.calendar,after.calendar)||
  !same(before.weather,after.weather)||!same(old.day,fresh.day)||old.steps!==fresh.steps||
  serial(old)!==a.serial||serial(fresh)!==a.serial||!p||!q||
  p.rest&&p.rest.phase!=='draft'||q.rest&&q.rest.phase!=='draft'||
  p.checks.some(c=>c.kind==='travel')||q.checks.some(c=>c.kind==='travel')||
  !Number.isSafeInteger(p.adjustTravel)||Math.abs(a.value-p.adjustTravel)!==1||p.adjustTravel!==q.adjustTravel||
  !same(old.procedureStats,fresh.procedureStats)||!same(old.heroes.filter(h=>!h.away).map(h=>h.id).sort(),fresh.heroes.filter(h=>!h.away).map(h=>h.id).sort()))return false;
 const {roles:oldRoles,...oldProcedure}=p,{roles:newRoles,...newProcedure}=q;
 return same(oldProcedure,newProcedure)&&same(oldRoles.filter(r=>r.tier!==undefined),newRoles.filter(r=>r.tier!==undefined));
}

// A manual check is still the same action if its own pending, eligible role
// and the actor's inputs are unchanged. Other members' newly submitted roles
// are resolved in the host's authoritative order, never re-rolled.
// A GM's manual treasure roll can be rebased only after the host has
// definitively rejected a stale revision. Recheck the exact location, day,
// dungeon turn, ledger and selected recipient's own equipment/capacity inputs.
// The UUID identifies the same roll even if its acknowledgement was lost.
export const isCrowTreasureRoll=a=>a?.kind==='expedition'&&a.op==='crow-treasure-roll'&&
 ['minor','major'].includes(a.table)&&uuid(a.requestId)&&(a.recipient===undefined||uuid(a.recipient))&&Number.isSafeInteger(a.serial)&&a.serial>0;
const treasureReceipt=(a,j)=>j?.treasureResults?.find(r=>r.id===a.requestId);
export function crowTreasureRollSatisfied(a,view){
 if(!isCrowTreasureRoll(a)||view?.expedition?.master!==true)return false;
 const r=treasureReceipt(a,view.expedition);
 return Boolean(r&&r.source==='gm:'+a.requestId&&r.kind===a.table&&r.recipient===a.recipient);
}
export function canRetryCrowTreasureRoll(a,before,after,master){
 const old=before?.expedition,fresh=after?.expedition;
 if(!isCrowTreasureRoll(a)||!master||old?.master!==true||fresh?.master!==true||
   before.mapMode!=='crows'||after.mapMode!=='crows'||before.mapVersion!==after.mapVersion||
   !Number.isSafeInteger(before.routeBasis)||before.routeBasis!==after.routeBasis||
   !sameHex(before.position,after.position)||!same(route(before),route(after))||before.rotated!==after.rotated||
   before.villageVisitBasis!==after.villageVisitBasis||!same(before.calendar,after.calendar)||
   !same(before.weather,after.weather)||before.dungeon?.id!==after.dungeon?.id||
   before.dungeonClock?.turn!==after.dungeonClock?.turn||
   serial(old)!==a.serial||serial(fresh)!==a.serial||!same(old.day,fresh.day)||
   !same(old.procedure,fresh.procedure)||!same(old.treasureResults??[],fresh.treasureResults??[])||
   treasureReceipt(a,old)||treasureReceipt(a,fresh))return false;
 if(!a.recipient)return true;
 const card=v=>v.heroCards?.find(c=>c.id===a.recipient),rows=v=>v.inventory?.filter(r=>r.holder===a.recipient);
 return Boolean(active(old,a.recipient)&&active(fresh,a.recipient)&&card(before)&&card(after)&&
   same(card(before),card(after))&&same(rows(before),rows(after))&&same(before.roster,after.roster));
}
export const isCrowRoleRoll=a=>a?.kind==='expedition'&&a.op==='crow-role-roll';
export function canRetryCrowRoleRoll(a,before,after,beforeCards,afterCards){
 if(!isCrowRoleRoll(a)||serial(before)!==a.serial||serial(after)!==a.serial||
   before?.master!==after?.master||before?.day?.mode!==after?.day?.mode||
   before?.procedureRestBasis!==after?.procedureRestBasis)return false;
 const old=active(before,a.hero),fresh=active(after,a.hero),assigned=role(before,a.hero);
 if(assigned?.task==='track'&&(assigned.trackApproval!=='approved'||assigned.trackRequestId!==a.trackRequestId))return false;
 if(!old?.editable||!fresh?.editable||old.roleCanRoll!==true||fresh.roleCanRoll!==true||
   old.roleOutcome!==undefined||fresh.roleOutcome!==undefined||old.roleToolEligible!==fresh.roleToolEligible||old.thisWayEligible!==fresh.thisWayEligible||
   !role(before,a.hero)||!same(roleStateValue(role(before,a.hero)),roleStateValue(role(after,a.hero)))||
   !same(before.procedureStats?.find(x=>x.id===a.hero),after.procedureStats?.find(x=>x.id===a.hero)))return false;
 if(beforeCards||afterCards){
  const card=cards=>cards?.find(c=>c.id===a.hero);
  if(!card(beforeCards)||!card(afterCards)||!same(card(beforeCards).crow,card(afterCards).crow))return false;
 }
 return true;
}

export function canRetryResolveAll(a,before,after){
 if(a?.kind!=='expedition'||a.op!=='crow-roles-all'||!before?.master||!after?.master||
    serial(before)!==a.serial||serial(after)!==a.serial||
    before.procedure?.checks.length!==0||after.procedure?.checks.length!==0)return false;
 const old=before.procedure.roles,newer=after.procedure.roles;
 // Resolve all includes newly submitted choices, but not a changed or
 // already resolved assignment that the GM has not seen. The host will
 // resolve in authoritative role order.
 return old.every(r=>same(r,newer.find(x=>x.hero===r.hero))&&active(after,r.hero))&&
   newer.every(r=>r.tier===undefined||old.some(x=>x.hero===r.hero&&same(x,r)))&&
   newer.some(r=>r.tier===undefined);
}

export const isRouteCommand=a=>['propose-route','confirm','cancel'].includes(a?.kind);
function route(v){return v?.proposedRoute??(v?.proposal!=null?[v.proposal]:[]);}
export function canRetryRoute(a,before,after){
 return isRouteCommand(a)&&Number.isSafeInteger(a.routeBasis)&&before?.routeBasis===a.routeBasis&&after?.routeBasis===a.routeBasis&&
  same(before.position,after.position)&&same(route(before),route(after))&&before.rotated===after.rotated&&
  (before.canCancelProposal===after.canCancelProposal)&&
  (a.kind!=='confirm'||!after.confirmWaitMs&&(!a.crowLostMode||same(before.expedition?.navigation,after.expedition?.navigation)));
}

// A master relocation selects an absolute existing hex. A revision caused
// only by inventory/chat/hero edits must not discard that selection; moving
// the party, changing the map or making a competing route proposal must.
export const isRelocateCommand=a=>a?.kind==='relocate-party';
const hex=p=>p&&Number.isSafeInteger(p.q)&&Number.isSafeInteger(p.r);
const sameHex=(a,b)=>hex(a)&&hex(b)&&a.q===b.q&&a.r===b.r;
const knownTarget=(v,p)=>hex(p)&&Array.isArray(v?.cells)&&v.cells.some(c=>sameHex(c,p));
const activeRest=v=>!!v?.expedition?.procedure?.rest&&v.expedition.procedure.rest.phase!=='draft';
// Visiting or leaving an institution is scoped to the same actual visit and
// physical position. A guest service/chat/inventory write can advance the room
// revision without changing this context; only then may a rejected action rebase.
export const isVillageVisitCommand=a=>['enter-village','leave-village'].includes(a?.kind);
export function canRetryVillageVisit(a,before,after,master){
 if(!isVillageVisitCommand(a)||!master||before?.mapMode!=='crows'||after?.mapMode!=='crows'||
    typeof before.mapVersion!=='string'||before.mapVersion!==after.mapVersion||
    !Number.isSafeInteger(before.routeBasis)||before.routeBasis!==after.routeBasis||
    !sameHex(before.position,after.position)||before.rotated!==after.rotated||!same(route(before),route(after))||
    activeRest(before)||activeRest(after)||!same(before.expedition?.procedure?.rest,after.expedition?.procedure?.rest)||
    before.villageVisitBasis!==after.villageVisitBasis||before.villageVisitNoteId!==after.villageVisitNoteId||
    !same(before.villageVisitChoices,after.villageVisitChoices))return false;
 const choices=before.villageVisitChoices;
 if(!Array.isArray(choices))return false;
 if(a.kind==='leave-village')return typeof before.villageVisitBasis==='string'&&typeof before.villageVisitNoteId==='string'&&choices.some(c=>c.noteId===before.villageVisitNoteId);
 return typeof a.noteId==='string'&&choices.some(c=>c.noteId===a.noteId)&&before.villageVisitNoteId!==a.noteId;
}
// A dismissal must target one tenure, not only an NPC id. A guest may
// update health/gear while the same hire is being dismissed. Only that
// unchanged tenure in the same visit can be retried after a definitive 409.
export const isVillageNpcDismiss=a=>a?.kind==='village-npc'&&a.op==='dismiss';
export function canRetryVillageNpcDismiss(a,before,after,master){
 if(!isVillageNpcDismiss(a)||!master||before?.mapMode!=='crows'||after?.mapMode!=='crows'||
    typeof before.mapVersion!=='string'||before.mapVersion!==after.mapVersion||
    !sameHex(before.position,after.position)||before.routeBasis!==after.routeBasis||
    before.dungeonInside||after.dungeonInside||activeRest(before)||activeRest(after)||
    typeof a.expectedHire!=='string'||typeof a.visitBasis!=='string'||
    before.villageVisitBasis!==a.visitBasis||after.villageVisitBasis!==a.visitBasis||
    before.villageVisitNoteId!==after.villageVisitNoteId)return false;
 const prev=before.villageNpcs?.find(n=>n.id===a.npcId),next=after.villageNpcs?.find(n=>n.id===a.npcId);
 return !!prev?.hired&&!!next?.hired&&prev.canDismiss===true&&next.canDismiss===true&&
    prev.pointId===next.pointId&&prev.pointId===before.villageVisitNoteId&&
    prev.employment?.requestId===a.expectedHire&&next.employment?.requestId===a.expectedHire&&
    typeof prev.employment.playerId==='string'&&typeof prev.employment.payerId==='string'&&
    prev.employment.playerId===next.employment.playerId&&prev.employment.payerId===next.employment.payerId;
}
export function captureRelocation(position,view){
 const selected={position:{q:position.q,r:position.r},revision:view.revision};
 // Keep legacy initial placement and older views on their exact revision.
 if(!hex(view.position)||!Number.isSafeInteger(view.routeBasis)||typeof view.mapVersion!=='string')return selected;
 return {...selected,origin:{q:view.position.q,r:view.position.r},routeBasis:view.routeBasis,mapVersion:view.mapVersion,
   proposal:route(view).slice(),rotated:view.rotated};
}
export function canKeepRelocation(selected,view,master){
 if(!master||!selected||!view||!knownTarget(view,selected.position)||activeRest(view))return false;
 if(selected.routeBasis===undefined)return selected.revision===view.revision;
 return Number.isSafeInteger(selected.routeBasis)&&selected.routeBasis===view.routeBasis&&
   typeof selected.mapVersion==='string'&&selected.mapVersion===view.mapVersion&&
   sameHex(selected.origin,view.position)&&same(selected.proposal,route(view))&&selected.rotated===view.rotated;
}
export function relocationCommandFields(selected){
 return {position:selected.position,...(selected.routeBasis!==undefined&&{routeBasis:selected.routeBasis,mapVersion:selected.mapVersion,origin:selected.origin})};
}
export function canRetryRelocation(a,before,after,master){
 if(!master||!isRelocateCommand(a)||!Number.isSafeInteger(a.routeBasis)||typeof a.mapVersion!=='string'||
   !knownTarget(before,a.position)||!knownTarget(after,a.position)||activeRest(before)||activeRest(after))return false;
 return before.routeBasis===a.routeBasis&&after.routeBasis===a.routeBasis&&
   before.mapVersion===a.mapVersion&&after.mapVersion===a.mapVersion&&
   sameHex(a.origin,before.position)&&sameHex(a.origin,after.position)&&same(route(before),route(after))&&before.rotated===after.rotated;
}

// A reversible camp request is tied to the location visible at the click.
// The map and private hero projections poll independently, so use the latest
// *displayed* map's basis. A pending proposal may only follow its exact
// confirmed arrival receipt, never another movement or relocation.
export const isCrowRestRequest=a=>a?.kind==='expedition'&&a.op==='crow-camp-request';
// Camp belongs to the whole party; the requesting player needs one exact
// active controlled Crow, not a frozen copy of every other owned member.
const campRequester=j=>j?.master===false?j.heroes?.find(h=>h.editable&&!h.away&&
 (!j.procedureStats||j.procedureStats.some(c=>c.id===h.id)))?.id:undefined;
export const isCrowPace=a=>a?.kind==='expedition'&&a.op==='crow-pace';
const paceOpen=j=>!!j?.day&&!j.day.spent&&!locked(j)&&!j.procedurePaceLocked&&!j.procedure?.interrupted&&!j.procedure?.rest&&!j.procedureRest;
const paceRequester=j=>j?.master===false?j.heroes?.find(h=>h.editable&&!h.away&&(!j.procedureStats||j.procedureStats.some(c=>c.id===h.id&&c.miasmaPermanent!==1)))?.id:undefined;
export function bindCrowPace(a,j){
 if(!isCrowPace(a)||!paceOpen(j))return a;
 const requester=paceRequester(j);
 return {...a,serial:serial(j)??1,pacePrevious:j.day.mode,...(uuid(requester)&&{paceRequester:requester})};
}
const samePaceAuthority=(a,before,after)=>isCrowPace(a)&&[1,2,3].includes(a.mode)&&[1,2,3].includes(a.pacePrevious)&&
 before?.master===after?.master&&(serial(before)??1)===a.serial&&(serial(after)??1)===a.serial&&paceOpen(before)&&paceOpen(after)&&before.day.mode===a.pacePrevious&&
 before.day.manualRange===after.day.manualRange&&
 (before.master?after.heroes?.some(h=>!h.away):uuid(a.paceRequester)&&paceRequester(before)===a.paceRequester&&active(after,a.paceRequester)?.editable===true&&(!after.procedureStats||after.procedureStats.some(c=>c.id===a.paceRequester&&c.miasmaPermanent!==1)));
export const canRetryCrowPace=(a,before,after)=>!!(samePaceAuthority(a,before,after)&&after.day.mode===a.pacePrevious&&a.mode!==a.pacePrevious);
export const crowPaceSatisfied=(a,before,after)=>!!(samePaceAuthority(a,before,after)&&after.day.mode===a.mode);
export function bindCrowRestRequest(a,j,world){
 if(!isCrowRestRequest(a))return a;
 const basis=world?.position&&Number.isSafeInteger(world.routeBasis)?world.routeBasis:j?.procedureRestBasis;
 if(!Number.isSafeInteger(basis))return a;
 const afterProposal=j?.master===false&&world?.position&&world.proposal!=null&&basis===world.routeBasis;
 const requester=campRequester(j);
 return {...a,restBasis:basis,...(afterProposal&&{restAfterProposal:true}),...(uuid(requester)&&{restRequester:requester})};
}
export function canRetryCrowRestRequest(a,before,after){
 if(!isCrowRestRequest(a)||serial(before)!==a.serial||serial(after)!==a.serial||
    before.master!==after.master)return false;
 const basis=Number.isSafeInteger(a.restBasis)?a.restBasis:before?.procedureRestBasis;
 if(!Number.isSafeInteger(basis)||
    (a.restAfterProposal===true?after.procedureRestArrival!==basis||after.steps!==0:after.procedureRestBasis!==basis))return false;
 const phase=j=>j.procedure?.rest?.phase??j.procedureRest?.phase;
 if([phase(before),phase(after)].some(x=>x&&x!=='draft'))return false;
 if(a.restRequester!==undefined){
  // The intent selected this exact requester when the button was clicked.
  // Never move it to a new requester, reuse a draft already on screen, or
  // follow the rest of the roster if that requester lost access/departed.
  return uuid(a.restRequester)&&before.master===false&&after.master===false&&
    !phase(before)&&campRequester(before)===a.restRequester&&
    active(after,a.restRequester)?.editable===true&&
    (!after.procedureStats||after.procedureStats.some(c=>c.id===a.restRequester));
 }
 // Legacy requests and master requests retain their stricter ownership guard.
 const owned=j=>(j.heroes??[]).filter(h=>!h.away&&(j.master||h.editable)).map(h=>h.id).sort();
 return owned(before).length>0&&same(owned(before),owned(after));
}

export const restRequestSatisfied=(a,before,after)=>canRetryCrowRestRequest(a,before,after)&&(after.procedure?.rest?.phase??after.procedureRest?.phase)==='draft';

// Confirm the identical draft with current player-authorized activities. A
// guest can choose a watch, activity or target without requiring another GM
// confirmation click. All GM decisions, location, members and exact expected
// debits must be unchanged. Changed/cancelled drafts, new stock allocation or
// a second race always require review; an ambiguous response is never replayed.
export const isCrowRestConfirm=a=>a?.kind==='expedition'&&a.op==='crow-confirm-camp';
export function bindCrowRestConfirm(a,j){
 const rest=j?.procedure?.rest;
 if(!isCrowRestConfirm(a)||j?.master!==true||rest?.phase!=='draft'||!uuid(rest.draftId)||!Number.isSafeInteger(j.procedureRestBasis))return a;
 return {...a,draftId:rest.draftId,restBasis:j.procedureRestBasis};
}
const gmCampSettings=({activities,activityTarget,watchHours,...settings})=>settings;
const independentHeroInputs=({activity,activityTarget,watchHours,sleep,ok,repair,tendedBy,tendApplied,tendExtra,healTwo,wound2,craftUnavailable,...inputs})=>inputs;
const confirmationInputs=j=>{
 const p=j.procedure,preview=j.procedureCamp;
 const {camp,...day}=p;
 return {day,gmCamp:gmCampSettings(camp),travel:j.day,clock:j.clock,time:j.time,calendarActive:j.calendarActive,
   weather:j.weather,stats:j.procedureStats,assets:j.assets,participants:j.heroes.filter(h=>!h.away).map(h=>h.id).sort(),
   heroes:preview.heroRows.map(independentHeroInputs),pets:preview.petRows,wages:preview.wages,
   debit:preview.debit,fresh:preview.fresh,checksReady:preview.checksReady,enough:preview.enough,timing:preview.timing,
   cooldown:preview.cooldown,cooldownUnknown:preview.cooldownUnknown};
};
export function canRetryCrowRestConfirm(a,before,after){
 const ready=j=>a.afterThreeDT===true?j?.procedureCamp?.canConfirmWithTimeAttestation||j?.procedureCamp?.canConfirm:j?.procedureCamp?.canConfirm;
 if(!isCrowRestConfirm(a)||!uuid(a.requestId)||!uuid(a.draftId)||!Number.isSafeInteger(a.restBasis)||
   before?.master!==true||after?.master!==true||serial(before)!==a.serial||serial(after)!==a.serial||
   before.procedureRestBasis!==a.restBasis||after.procedureRestBasis!==a.restBasis||
   before.procedure?.rest?.phase!=='draft'||after.procedure?.rest?.phase!=='draft'||
   before.procedure.rest.draftId!==a.draftId||after.procedure.rest.draftId!==a.draftId||
   !ready(before)||!ready(after)||!Array.isArray(before.procedureCamp.heroRows)||!Array.isArray(after.procedureCamp.heroRows))return false;
 return same(confirmationInputs(before),confirmationInputs(after));
}

// A guest's optional, reversible draft inputs can be rebased once after a
// definitive stale revision. A fresh ID distinguishes cancellation/reopening
// the same day at the same hex. Never retry a confirm, roll or resource debit.
const restDraftFields=new Set(['activities','activityTarget','watchHours','lodging','food','wounds','miasmaWound2','craftChoice','craftSurplus','rationPreference','heartyWounds','fullRation']);
// A dungeon rest draft's GM encounter timing/exposure is independent of
// guest-owned activity edits, but only within the same dungeon and draft.
export const isDungeonRestSetting=a=>a?.kind==='expedition'&&a.op==='crow-camp-set'&&(a.field==='miasma'?typeof a.value==='boolean':a.field==='dungeonCheckMinute'&&Number.isSafeInteger(a.value)&&a.value>=0&&a.value<=1440);
export function bindDungeonRestSetting(a,view){
 const p=view?.expedition?.procedure;
 if(!isDungeonRestSetting(a)||view?.expedition?.master!==true||!uuid(view?.dungeon?.id)||p?.rest?.phase!=='draft'||!uuid(p.rest.draftId)||!Number.isSafeInteger(view.expedition.procedureRestBasis))return a;
 return {...a,dungeonId:view.dungeon.id,draftId:p.rest.draftId,restBasis:view.expedition.procedureRestBasis};
}
const dungeonRestBasis=(a,view)=>view?.expedition?.master===true&&view.dungeon?.id===a.dungeonId&&view.expedition.procedure?.serial===a.serial&&view.expedition.procedure.rest?.phase==='draft'&&view.expedition.procedure.rest.draftId===a.draftId&&view.expedition.procedureRestBasis===a.restBasis;
export function dungeonRestSettingRebase(a,before,after){
 if(!isDungeonRestSetting(a)||!uuid(a.dungeonId)||!uuid(a.draftId)||!Number.isSafeInteger(a.restBasis)||!dungeonRestBasis(a,before)||!dungeonRestBasis(a,after))return 'reject';
 const old=before.expedition.procedure.camp,fresh=after.expedition.procedure.camp;
 if(old.hours!==fresh.hours||a.field==='dungeonCheckMinute'&&a.value>fresh.hours*60)return 'reject';
 if(a.field==='miasma'&&fresh.miasmaChosen===true&&fresh.miasma===a.value||a.field==='dungeonCheckMinute'&&fresh.dungeonCheckMinute===a.value)return 'satisfied';
 return old[a.field]===fresh[a.field]&&(a.field!=='miasma'||old.miasmaChosen===fresh.miasmaChosen)?'retry':'reject';
}
// A GM's explicit time attestation is independent of another player's
// reversible activity edit. It can rebase once, but only to the same draft,
// location, prior rest and elapsed-time evidence (never a new rest/roll).
export const isCrowRestTimeAttestation=a=>a?.kind==='expedition'&&a.op==='crow-camp-set'&&a.field==='afterThreeDT'&&a.value===true;
export function bindCrowRestTimeAttestation(a,view){
 const j=view?.expedition,rest=j?.procedure?.rest;
 if(!isCrowRestTimeAttestation(a)||j?.master!==true||rest?.phase!=='draft'||!uuid(rest.draftId)||!Number.isSafeInteger(j.procedureRestBasis))return a;
 return {...a,draftId:rest.draftId,restBasis:j.procedureRestBasis};
}
const timeAttestBasis=(a,view)=>view?.expedition?.master===true&&view.expedition.procedure?.serial===a.serial&&view.expedition.procedure.rest?.phase==='draft'&&view.expedition.procedure.rest.draftId===a.draftId&&view.expedition.procedureRestBasis===a.restBasis;
const timeAttestInputs=view=>{
 const j=view.expedition,p=j.procedure,preview=j.procedureCamp;
 return {calendar:view.calendar,dungeon:view.dungeon?.id,clock:j.clock,last:p.last?.serial,endedAt:p.last?.endedAt,endedDay:p.last?.endedDay,dungeonRest:p.last?.dungeonRest,hours:p.camp.hours,sleep:p.camp.sleep,cooldown:preview.cooldown,cooldownUnknown:preview.cooldownUnknown,dungeonCooldownTracked:preview.dungeonCooldownTracked};
};
export function crowRestTimeAttestationRebase(a,before,after){
 if(!isCrowRestTimeAttestation(a)||!uuid(a.draftId)||!Number.isSafeInteger(a.restBasis)||!timeAttestBasis(a,before)||!timeAttestBasis(a,after)||!before.expedition.procedureCamp||!after.expedition.procedureCamp||!same(timeAttestInputs(before),timeAttestInputs(after)))return 'reject';
 const old=before.expedition.procedure.camp,fresh=after.expedition.procedure.camp,preview=after.expedition.procedureCamp;
 if(preview.dungeonCooldownTracked||!(preview.cooldown>0||preview.cooldownUnknown))return 'reject';
 if(fresh.afterThreeDT===true)return 'satisfied';
 return old.afterThreeDT===fresh.afterThreeDT?'retry':'reject';
}
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export const isCrowRestDraftChoice=a=>a?.kind==='expedition'&&a.op==='crow-camp-set'&&restDraftFields.has(a.field)&&uuid(a.hero)&&
 (a.field==='fullRation'?typeof a.value==='boolean':a.field==='heartyWounds'?Array.isArray(a.value)&&a.value.length<=2&&new Set(a.value).size===a.value.length&&a.value.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=10):a.field==='rationPreference'?['normal','hearty'].includes(a.value):a.field==='craftSurplus'?typeof a.value==='boolean':a.field==='watchHours'?Number.isSafeInteger(a.value)&&a.value>=0&&a.value<=24:['wounds','miasmaWound2'].includes(a.field)?Number.isSafeInteger(a.value)&&a.value>=0&&a.value<=10:a.field==='food'?['stock','equivalent','none'].includes(a.value):a.field==='activityTarget'?a.value===''||uuid(a.value):a.field==='lodging'?a.value===''||(['inn','home','guild'].includes(a.value)&&uuid(a.visitId)):typeof a.value==='string');

// Only the guest projection is accepted; master edits have their own authority
// and do not silently reuse this narrower own-row rebase policy.
export function bindCrowRestDraftChoice(a,j){
 if(!isCrowRestDraftChoice(a)||j?.master!==false||j.procedureRest?.phase!=='draft'||!uuid(j.procedureRest.draftId)||!Number.isSafeInteger(j.procedureRestBasis))return a;
 return {...a,draftId:j.procedureRest.draftId,restBasis:j.procedureRestBasis};
}
const ownDraft=(j,id)=>j?.procedureRest?.own?.find(h=>h.id===id);
const ownDraftInputs=h=>h&&{activity:h.activity,activityTarget:h.activityTarget??'',activityHours:h.activityHours,watchHours:h.watchHours,
 sleep:h.sleep,foodOk:h.foodOk,need:h.need,ok:h.ok,plannedRations:h.plannedRations,choice:h.choice,ordinary:h.ordinary,wound:h.wound,wound2:h.wound2,healTwo:h.healTwo,hireling:!!h.hireling,repairChoices:h.repairChoices??[],craftChoice:h.craftChoice??'',craftChoices:h.craftChoices??[],craftSurplus:!!h.craftSurplus,rationChoices:h.rationChoices??[],preference:h.preference,heartyWounds:h.heartyWounds??[],canFullRation:!!h.canFullRation,fullRation:!!h.fullRation};
export function canRetryCrowRestDraftChoice(a,before,after){
 if(!isCrowRestDraftChoice(a)||before?.master!==false||after?.master!==false||serial(before)!==a.serial||serial(after)!==a.serial||
  !uuid(a.draftId)||before.procedureRest?.draftId!==a.draftId||after.procedureRest?.draftId!==a.draftId||
  before.procedureRest.phase!=='draft'||after.procedureRest.phase!=='draft'||
  !Number.isSafeInteger(a.restBasis)||before.procedureRestBasis!==a.restBasis||after.procedureRestBasis!==a.restBasis||
  !Number.isSafeInteger(before.procedureRest.hours)||before.procedureRest.hours!==after.procedureRest.hours||
  !active(before,a.hero)?.editable||!active(after,a.hero)?.editable)return false;
 const old=ownDraft(before,a.hero),fresh=ownDraft(after,a.hero);
 if(!old||!fresh||!same(ownDraftInputs(old),ownDraftInputs(fresh)))return false;
 if(['food','wounds','miasmaWound2'].includes(a.field)){
  if(!before.dungeonInside||!after.dungeonInside)return false;
  return a.field==='food'||a.value===0||old.ordinary?.includes(a.value);
 }
 if(a.field==='lodging'){
  const lodging=h=>({visit:h.lodgingVisit,options:h.lodgings??[],choice:h.lodging??'',paid:!!h.lodgingPaid,gold:h.lodgingGold??0,invalid:!!h.lodgingInvalid});
  if(!same(lodging(old),lodging(fresh)))return false;
  return a.value===''?!!old.lodging:old.lodgingVisit===a.visitId&&fresh.lodgingVisit===a.visitId&&!!old.lodgings?.includes(a.value)&&!!fresh.lodgings?.includes(a.value);
 }
 if(a.field==='fullRation')return !!old.canFullRation;
 if(a.field==='rationPreference')return old.rationChoices?.includes(a.value);
 if(a.field==='heartyWounds')return a.value.length===old.heartyWounds?.length&&a.value.every(n=>old.ordinary?.includes(n)&&n!==old.wound&&n!==old.wound2);
 if(a.field==='craftSurplus')return old.activity==='craft';
 if(a.field==='craftChoice')return a.value===''||old.craftChoices?.some(r=>r.key===a.value);
 const target=a.field==='activityTarget'?a.value:old.activityTarget;
 if(!target)return true;
 // A repair target is a real item in the actor's private choices; tending
 // targets an active ally. The host still checks uniqueness and validity.
 if(old.activity==='harvest')return [old,fresh].every(h=>h.harvestChoices?.some(r=>r.id===target));
 if(old.activity==='repair')return [old,fresh].every(h=>h.repairChoices?.some(r=>r.id===target));
 return old.activity==='tend'&&target!==a.hero&&Boolean(active(before,target)&&active(after,target));
}

// A local stash is relative to the actual position at the moment of the
// click. Public map and private sheet views can arrive in either order.
export const isLocalStashCreate=a=>a?.kind==='expedition'&&a.op==='store';
export function bindLocalStashCreate(a,j,world){
 if(!isLocalStashCreate(a)||!j?.localStashes||!uuid(a.storeId))return a;
 const basis=world?.position&&Number.isSafeInteger(world.routeBasis)?world.routeBasis:j.stashContext?.placed?j.stashContext.basis:undefined;
 return Number.isSafeInteger(basis)?{...a,stashBasis:basis}:a;
}
export function canRetryLocalStashCreate(a,before,after){
 if(!isLocalStashCreate(a)||!uuid(a.storeId)||!Number.isSafeInteger(a.stashBasis)||!before?.localStashes||!after?.localStashes||
  before.master!==after.master||!after.stashContext?.placed||after.stashContext.basis!==a.stashBasis||
  (before.stores??[]).some(s=>s.id===a.storeId)||(after.stores??[]).some(s=>s.id===a.storeId))return false;
 return a.hero?active(before,a.hero)?.editable===true&&active(after,a.hero)?.editable===true:before.master===true;
}

export const isCrowRestCancel=a=>a?.kind==='expedition'&&a.op==='crow-camp-cancel';
const restDraft=j=>j?.procedure?.rest??j?.procedureRest;
export function bindCrowRestCancel(a,j){
 const rest=restDraft(j);
 if(!isCrowRestCancel(a)||rest?.phase!=='draft'||!uuid(rest.draftId)||!Number.isSafeInteger(j.procedureRestBasis)||
  (!j.master&&(!rest.canCancel||!uuid(rest.requester))))return a;
 return {...a,draftId:rest.draftId,restBasis:j.procedureRestBasis,...(rest.requester&&{restRequester:rest.requester})};
}
export function canRetryCrowRestCancel(a,before,after){
 if(!isCrowRestCancel(a)||!uuid(a.draftId)||!Number.isSafeInteger(a.restBasis)||before?.master!==after?.master||
  serial(before)!==a.serial||serial(after)!==a.serial||before.procedureRestBasis!==a.restBasis||after.procedureRestBasis!==a.restBasis)return false;
 return [before,after].every(j=>{const r=restDraft(j);return r?.phase==='draft'&&r.draftId===a.draftId&&r.requester===a.restRequester&&
 (j.master||r.canCancel&&uuid(a.restRequester)&&active(j,a.restRequester)?.editable===true);});
}

// An editor is based on an immutable map digest, orientation and route
// context. Chat/service/hero changes alone do not invalidate the edit.
export function canRebaseVttMapEdit(before,after,editBase){
 return !!before&&!!after&&typeof editBase==='string'&&before.mapVersion===editBase&&after.mapVersion===editBase&&
  Number.isSafeInteger(before.revision)&&Number.isSafeInteger(after.revision)&&after.revision>=before.revision&&
  before.mapMode===after.mapMode&&before.rotated===after.rotated&&
  same(before.position,after.position)&&same(route(before),route(after))&&
  (after.revision===before.revision||Number.isSafeInteger(before.routeBasis)&&before.routeBasis===after.routeBasis);
}

const stashTransferTargets=(a,j,rows)=>[a.holder,rows?.find(r=>r.id===a.entryId)?.holder]
 .map(id=>j?.stores?.find(s=>s.id===id)).filter(Boolean);
export function bindLocalStashTransfer(a,j,world,rows){
 if(a?.kind!=='inventory-transfer'||!j?.localStashes||!stashTransferTargets(a,j,rows).length)return a;
 const basis=world?.position&&Number.isSafeInteger(world.routeBasis)?world.routeBasis:j.stashContext?.placed?j.stashContext.basis:undefined;
 return Number.isSafeInteger(basis)?{...a,stashBasis:basis}:a;
}
export function canRetryLocalStashTransfer(a,before,after,beforeRows,afterRows){
 if(a?.kind!=='inventory-transfer'||!Number.isSafeInteger(a.stashBasis)||!after?.stashContext?.placed||
  after.stashContext.basis!==a.stashBasis||before?.master!==after?.master||!same(beforeRows,afterRows))return false;
 const targets=stashTransferTargets(a,before,beforeRows);
 return targets.length>0&&same(targets,stashTransferTargets(a,after,afterRows));
}
