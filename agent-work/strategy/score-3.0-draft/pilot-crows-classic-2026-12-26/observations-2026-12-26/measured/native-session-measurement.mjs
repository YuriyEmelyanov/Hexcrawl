// Read-only browser input telemetry for disposable production QA. It neither
// changes network/RTC/RNG nor records text, URLs, key values, selectors or tokens.
// Trusted browser events emitted by automation are NOT real human effort.
import {performance} from 'node:perf_hooks';
const actors=['GM','A','B'];
const totals=()=>Object.fromEntries(actors.map(a=>[a,{}]));
const increment=(bucket,key,n=1)=>bucket[key]=(bucket[key]??0)+n;
const rounded=n=>Math.round(n*1000)/1000;
export function createNativeMeasurement(){
 const steps=[],notes=[],pages=new Map(),unattributed=totals(),drainWarnings=[];
 const started=performance.now();let active,seq=0;
 const binding='__hexcrawlDisposableQAMeasureInput';
 async function attach(page,actor,contextLabel){
  if(!actors.includes(actor))throw Error('Unknown QA actor');
  if(pages.has(page))throw Error('Telemetry already attached');
  pages.set(page,{actor,contextLabel});
  await page.exposeBinding(binding,(_source,key)=>{
   if(typeof key!=='string'||!/^((trusted|synthetic)_(click_(mouse|touch|pen|keyboard_or_unknown)|pointer_down_(mouse|touch|pen|unknown)|keydown(_repeat)?|input|change|drag_start|drop|contextmenu))$/.test(key))return;
   increment(active?.events[actor]??unattributed[actor],key);
  });
  await page.addInitScript(({binding})=>{
   if(window.top!==window||window.__hexcrawlDisposableQAMeasureInstalled)return;
   window.__hexcrawlDisposableQAMeasureInstalled=true;
   const pending=new Set();let lastPointer={kind:'unknown',at:0};
   const kind=e=>['mouse','touch','pen'].includes(e.pointerType)?e.pointerType:'unknown';
   const emit=key=>{try{const p=Promise.resolve(window[binding](key));pending.add(p);p.catch(()=>{}).finally(()=>pending.delete(p));}catch{}};
   Object.defineProperty(window,'__hexcrawlDisposableQADrain',{value:()=>Promise.allSettled([...pending]),configurable:true});
   for(const event of ['pointerdown','click','keydown','input','change','dragstart','drop','contextmenu']){
    addEventListener(event,e=>{
     const prefix=e.isTrusted?'trusted_':'synthetic_';
     let key;
     if(event==='pointerdown'){lastPointer={kind:kind(e),at:performance.now()};key='pointer_down_'+lastPointer.kind;}
     else if(event==='click'){
      const pointer=kind(e),recent=performance.now()-lastPointer.at<1500;
      key='click_'+(pointer!=='unknown'?pointer:e.detail>0&&recent&&lastPointer.kind!=='unknown'?lastPointer.kind:'keyboard_or_unknown');
     }else if(event==='keydown')key='keydown'+(e.repeat?'_repeat':'');
     else if(event==='dragstart')key='drag_start';
     else key=event;
     emit(prefix+key);
    },{capture:true,passive:true});
   }
  },{binding});
 }
 async function drain(){
  for(const [page,{actor,contextLabel}] of pages){
   if(page.isClosed())continue;
   // Local read-only flush of asynchronous observation callbacks; no application actions.
   try{await Promise.race([page.evaluate(()=>window.__hexcrawlDisposableQADrain?.()),new Promise((_,reject)=>{const timeout=setTimeout(()=>reject(Error('telemetry flush timeout')),1500);timeout.unref?.();})]);}
   catch{drainWarnings.push({step_id:active?.id??null,actor,context:contextLabel,reason:'document changed/closed or flush timeout; event counts may be undercounts'});}
  }
 }
 async function finish(status='SCRIPTED_BOUNDARY_REACHED'){
  if(!active)return;
  const end=performance.now();await drain();
  active.scripted_wall_seconds=rounded((end-active.start_ms)/1000);
  active.status=status;
  const {start_ms,...entry}=active;steps.push(entry);active=undefined;
 }
 async function advance(profile,label,caseIds,kind='scripted_gameplay'){
  await finish();
  if(!['classic','crows'].includes(profile)||!Array.isArray(caseIds)||!caseIds.every(x=>/^[GWHDCPR]\d{2}\.\d$/.test(x)))throw Error('Invalid measurement phase');
  active={id:'step-'+String(++seq).padStart(3,'0'),profile:profile.toUpperCase(),label,case_ids:caseIds,phase_kind:kind,start_ms:performance.now(),events:totals(),script_operations:totals(),human_effort_seconds:null,human_action_counts:null,full_case_result:'NOT_RUN_AS_FULL_MODEL_CASE'};
 }
 function operation(actor,kind,count=1){if(!active||!actors.includes(actor)||!Number.isInteger(count)||count<1)throw Error('Invalid scripted operation');increment(active.script_operations[actor],kind,count);}
 function operationPage(page,kind,count=1){const data=pages.get(page);if(!data)throw Error('Uninstrumented QA page');operation(data.actor,kind,count);}
 function observe(kind,detail){
  if(!active)throw Error('Observation outside measurement step');
  if(!['legitimate_gm_decision','legitimate_player_decision','external_bookkeeping_probe','observed_external_bookkeeping_need','coverage_limit','evidence_only'].includes(kind))throw Error('Unknown observation kind');
  notes.push({step_id:active.id,profile:active.profile,case_ids:active.case_ids,kind,...detail});
 }
 function snapshot(){return {method:{name:'trusted/synthetic browser DOM event observation of Playwright script',wall_time:'scripted step wall time incl automation/network/storage waits. This is NOT measured human time.',click_tap_key_counts:'Separate trusted click_mouse, click_touch (tap), click_pen, click_keyboard_or_unknown, keydown and repeat. Pointerdown/drag_start/drop/input/change diagnostics overlap clicks; do not sum all event types into a human action total.',programmatic:'fill/selectOption/setInputFiles/browser navigation may use synthetic or trusted input/change events without physical clicks/keypresses; scripted operations are separately tagged where directly observed. Do not equate synthetic events to people actions.',coverage:'Step case IDs are component references, not full passed cases. Evidence_only steps not ordinary play. Native transport first, no relay mock/fake clock/RNG replacement.',privacy:'No key text, input content, selectors, URLs or access data collected by telemetry. Counts may undercount around sudden navigation/close; drain warnings retained.'},total_scripted_wall_seconds:rounded((performance.now()-started)/1000),steps,notes,unattributed_events:unattributed,drain_warnings:drainWarnings,human_effort_seconds:null,external_bookkeeping_actual_seconds:null,external_bookkeeping_actual_actions:null};}
 return {attach,drain,finish,advance,operation,operationPage,observe,snapshot};
}
