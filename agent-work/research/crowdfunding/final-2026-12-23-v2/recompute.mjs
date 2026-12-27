import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

const read = file => JSON.parse(readFileSync(file, "utf8"));
const sibling = name => new URL(name, import.meta.url);
const inputs = read(sibling("inputs.json"));
const baseline = read(process.argv[2] ?? sibling("../../../market/three-scenario-ranking-2026-11-15.json"));

const calculate = (baseline, ledger, qualitative)=>{
const cfg=[{label:"conservative",K:3,G:.35,mix:0,distinct:0,sdK:2},{label:"reference",K:6,G:.5,mix:.5,distinct:.5,sdK:4},{label:"optimistic",K:12,G:.6,mix:1,distinct:1,sdK:8}];
const stat=xs=>xs.length?{campaigns:xs.length,maximum:Math.max(...xs.map(x=>x.n)),pledge_occurrences:xs.reduce((s,x)=>s+x.n,0),complete_overlap:Math.max(...xs.map(x=>x.n)),no_overlap:xs.reduce((s,x)=>s+x.n,0),keys:xs.map(x=>x.key)}:{campaigns:0,maximum:null,pledge_occurrences:null,complete_overlap:null,no_overlap:null,keys:[]};
const mean=(a,b,t)=>a+(b-a)*t;
const order=(list,value)=>list.map(x=>({x,v:value(x)})).filter(a=>a.v!==null).sort((a,b)=>b.v-a.v||a.x.id.localeCompare(b.x.id)).map((a,i,L)=>({id:a.x.id,value:a.v,rank:1+(L.filter(b=>b.v>a.v).length+(L.filter(b=>b.v===a.v).length-1)/2)}));
const rs=baseline.rows, ids=[...new Set([...rs.map(x=>x.id),...qualitative.map(x=>x.id),...ledger.flatMap(x=>x.systems)])];
const raw={};
const sourcesById={};
for(const id of ids){const l=ledger.filter(x=>x.systems.includes(id)), one=l.filter(x=>x.kind!=="shared");sourcesById[id]=one;raw[id]={core:stat(one.filter(x=>x.kind==="core")),regional_modules:stat(one.filter(x=>/module/.test(x.kind))),combined_exclusive:stat(one),shared_campaign_refs:l.filter(x=>x.kind==="shared").map(x=>x.key)};}
const q=new Map(qualitative.map(x=>[x.id,x]));
const axis=(p,k)=>k===1?p[1]+p[2]:p[k===0?0:3];
const estimate=(id,index,config,opts={})=>{
const b=rs.find(x=>x.id===id),s=id==="SI"?null:b?.scenarios?.[index],z=raw[id], cs=cfg[index], ref=rs.find(x=>x.id==="CROWS").scenarios[index];
const original=b?.scenarios?.[index]?.U??[null,null,null], mix=opts.mix??config.mix, distinct=opts.distinct??config.distinct;
const prior=s?.M??null;
const observed=z.core;
const newRows=sourcesById[id].filter(x=>x.kind==="core"&&x.profile!=="existing");
const observedNew=stat(newRows);
const a=observedNew.campaigns?mean(observedNew.maximum,observedNew.pledge_occurrences,distinct):null;
const M=prior??(a!==null?a*cs.K*cs.G:null);
const profile=newRows[0]?.profile??null;
let p=s?[...s.p]:profile?[0,1,2].map(k=>axis(baseline.archetypes[profile].p[index],k)):[null,null,null];
if(!s&&["ready","mixed"].includes(profile))p[0]=null;
if(id==="ROP"&&s){p[1]=axis(baseline.archetypes.ready.p[index],1);p[2]=axis(baseline.archetypes.ready.p[index],2);}
const exposure=s?.T??ref.T, R=s?.R??ref.R, C=s?.C??ref.C;
const axes=[0,1,2].map(k=>{
 const rawTarget=M===null||p[k]===null?null:M*p[k];
 const mods=sourcesById[id].filter(x=>!opts.omitModules&&x.kind==="module"&&(k===1?x.profile.includes("d"):k===2?x.profile.includes("p"):false));
 const amts=mods.map(x=>x.n*(x.mixed_offer?mix:1));
 const single=amts.length?Math.max(...amts):null, all=amts.length?amts.reduce((a,b)=>a+b,0):null;
 const moduleN=single===null?null:mean(single,all,distinct);
 let reused=sourcesById[id].filter(x=>x.kind==="reused_module"&&(k===1?x.profile.includes("d"):k===2?x.profile.includes("p"):false));
 let reusedTarget=reused.length&&M!==null?Math.min(M, Math.max(...reused.map(x=>x.n))*mix*(id==="SD"?cs.sdK:cs.K)*cs.G):null;
 if(opts.omitReused)reusedTarget=null;
 const targetStarting=rawTarget===null?null:Math.max(rawTarget,reusedTarget??rawTarget);
 const add=moduleN===null?null:moduleN*cs.K*cs.G;
 let target=targetStarting===null?null:(add===null?targetStarting:Math.min(M,Math.max(targetStarting,add)+distinct*Math.min(targetStarting,add)));
 return {p_prior:p[k],p_effective:target===null||M===0?null:target/M,raw_target:rawTarget,reclassified_target:reusedTarget,module_supporter_equivalent:moduleN,module_proxy_before_union:add,module_keys:mods.map(x=>x.key),effective_target:target,D:target===null?null:target*exposure,U:target===null?null:target*exposure*R*C,active_U:original[k]};
 });
return {id,name:b?.name??q.get(id)?.title??newRows[0]?.title??id,prior_M:prior,core_N_used:s?null:a,M,profile:s?"baseline_preserved":profile,T:exposure,R,C,axes};
};
const pack=(index,opts={})=>{
 const cfg0=cfg[index], rows=ids.map(id=>estimate(id,index,cfg0,opts));
 const perAxis=[0,1,2].map(k=>order(rows,x=>x.axes[k].U));const complete=rows.filter(x=>x.axes.every(y=>y.U!==null));
 const common=[0,1,2].map(k=>new Map(order(complete,x=>x.axes[k].U).map(x=>[x.id,x.rank])));
 const composite=order(complete,x=>-common.reduce((n,m)=>n+m.get(x.id),0)/3);
 for(const x of rows){x.ranks=perAxis.map(t=>t.find(y=>y.id===x.id)?.rank??null);x.overall_rank=composite.find(y=>y.id===x.id)?.rank??null;}
 return {parameters:{...cfg0,...opts},rows,ordered_play_now:perAxis[2].map(x=>x.id),ordered_overall:composite.map(x=>x.id)};
};
const baselineById=Object.fromEntries(rs.map(x=>[x.id,{title:x.name,overall:x.scenarios?.[1]?.overall_place??null,ranks:x.scenarios?.[1]?.ranks??[null,null,null],U:x.scenarios?.[1]?.U??[null,null,null]}]));
const scenarios=cfg.map((_,i)=>pack(i));const sensitivity={reference_full_overlap:pack(1,{distinct:0}),reference_no_overlap:pack(1,{distinct:1}),reference_no_reclassification:pack(1,{omitReused:true}),reference_exclude_mixed:pack(1,{mix:0}),reference_without_module_update:pack(1,{omitReused:true,omitModules:true})};
return {baselineById,raw,scenarios,sensitivity};
};
const rankingView = m=>({id:"HX-RSR-CF-HEX-RANK-20261223-v2",version:2,status:"awaiting_owner_approval",scenario_axes:["create","develop","play_now"],recommended:{calibration:"reference",for_ready_hexcrawl:"ordered_play_now",general:"ordered_overall"},baselineById:m.baselineById,raw:m.raw,scenarios:m.scenarios});
const sensitivityView = m=>Object.fromEntries(Object.entries(m.sensitivity).map(([id,s])=>[id,{parameters:s.parameters,ordered_play_now:s.ordered_play_now,ordered_overall:s.ordered_overall,rows:s.rows.map(x=>({id:x.id,ranks:x.ranks,overall_rank:x.overall_rank,U:x.axes.map(y=>y.U),p_eff:x.axes.map(y=>y.p_effective)}))}]));
const validate = (base,inputs,m)=>{
 const check=(c,msg)=>{if(!c)throw Error(msg);};
 const l=inputs.ledger;
 check(new Set(l.map(x=>x.key)).size===l.length,"Campaign identity collision");
 check(l.every(x=>Number.isSafeInteger(x.n)&&x.n>0&&x.evidence_ref&&x.systems.length>0&&(x.kind==="shared"?x.systems.length>1:x.systems.length===1)),"Invalid campaign input");
 const c=inputs.coverage;
 check(c.by_platform.length===9&&c.by_platform.reduce((p,x)=>p+x.reviewed,0)===c.reviewed_unique&&c.by_platform.reduce((p,x)=>p+x.known,0)===c.known_unique,"Coverage reconciliation failed");
 check((100*c.reviewed_unique/c.known_unique).toFixed(2)==="55.48"&&c.all_existing_population===null,"Coverage definition changed");
 check(base.rows.filter(x=>x.scenarios?.[1]?.overall_place!=null).length===71,"Unexpected approved baseline");
 const effectiveKeys=new Set(m.scenarios.flatMap(s=>s.rows.flatMap(x=>x.axes.flatMap(y=>y.module_keys))));
 check(l.filter(x=>x.kind==="shared"||x.kind==="reused_module"||x.kind==="dependent_module").every(x=>!effectiveKeys.has(x.key)),"Campaign added more than once or counted across systems");
 const sdModule=l.filter(x=>x.systems.includes("SD")&&x.kind==="reused_module");
 check(sdModule.length===1&&sdModule[0].n===17339,"Western Reaches anchor error");
 for(const [i,s] of m.scenarios.entries()){
  check(s.ordered_play_now.length===96&&s.ordered_overall.length===87&&s.rows.filter(x=>x.ranks[0]!==null).length===88,"Ranking incomplete");
  check(s.rows.every(x=>x.axes.every(y=>y.U===null||Number.isFinite(y.U)&&y.U>=0&&y.effective_target<=x.M)),"Out of bounds U or M");
  const table=new Map(s.rows.map(x=>[x.id,x]));
  check(table.get("CROWS").M===base.rows.find(x=>x.id==="CROWS").scenarios[i].M,"Crows anchor unexpectedly changed");
  check(table.get("SI").ranks.every(x=>x===null),"Sundered Isles received a separate rank");
  check(s.ordered_play_now.every((id,j,a)=>!j||table.get(a[j-1]).axes[2].U>=table.get(id).axes[2].U),"Ready table is out of order");
 }
 check(m.scenarios[1].ordered_play_now.slice(0,7).join(",")==="DND5,PF2,TOR2,SD,DW,OSE,CROWS","Unexpected ready leaders");
 return true;
};

const model = calculate(baseline, inputs.ledger, inputs.qualitative);
validate(baseline, inputs, model);
for (const [file, value] of [["ranking.json", rankingView(model)], ["sensitivity.json", sensitivityView(model)]]) {
  if (process.argv.includes("--write")) {
    writeFileSync(sibling(file), JSON.stringify(value, null, 2) + "\n");
  } else {
    assert.deepEqual(value, read(sibling(file)), file + " mismatch");
  }
}
process.stdout.write("Verified 3 scenarios, 96 ready-play estimates, 87 overall places and 55.48% known coverage.\n");
