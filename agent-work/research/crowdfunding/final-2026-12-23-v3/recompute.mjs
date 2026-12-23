import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const baseline = read("../../../market/three-scenario-ranking-2026-11-15.json");
const prior = read("../final-2026-12-23-v2/ranking.json");
const inputs = read("../final-2026-12-23-v2/inputs.json");
const audit = read("evidence.json");
const recalculateV2 = (baseline, ledger, qualitative)=>{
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
const calculateV3 = (v2,prior,inputs,audit,corrected)=>{
const ids=v2.scenarios[1].rows.map(x=>x.id);
const controls=audit.controls;
const successful=l=>audit.campaign_metadata[l.key]?.funded_verified===true;
const bound=a=>a.length?[Math.max(...a.map(x=>x.n)),a.reduce((s,x)=>s+x.n,0)]:null;
const ratio=(a,b)=>a&&b?[a[0]/b[1],a[1]/b[0]]:null;
const evidence=Object.fromEntries(ids.map(id=>{
 const owned=inputs.ledger.filter(x=>x.systems.length===1&&x.systems[0]===id);
 const cores=owned.filter(x=>x.kind==="core"), modules=owned.filter(x=>x.kind.includes("module"));
 const relevant=controls.filter(x=>x.system===id);
 const verifiedOther=relevant.filter(x=>x.classification==="verified_nonhex_product");
 const byCore=cores.map(c=>{
  const c0=audit.campaign_metadata[c.key];
  const matched=modules.filter(x=>{const b=audit.campaign_metadata[x.key];return c0?.year&&b?.year&&b.platform&&b.platform===c0.platform&&Math.abs(c0.year-b.year)<=2;});
  return {core:c.key,n:c.n,year:c0?.year??null,platform:c0?.platform??null,matched_keys:matched.map(x=>x.key),matched_backers_bounds:bound(matched),matched_backers_to_core:ratio(bound(matched),[c.n,c.n]),same_year_keys:matched.filter(x=>audit.campaign_metadata[x.key].year===c0.year).map(x=>x.key)};
 });
 const funded=modules.filter(successful), knownClassified=modules.length+verifiedOther.length;
 return [id,{module_keys:modules.map(x=>x.key),shared_keys:inputs.ledger.filter(x=>x.kind==="shared"&&x.systems.includes(id)).map(x=>x.key),core_keys:cores.map(x=>x.key),controls:relevant.map(x=>x.key),observed:{regional_with_count:modules.length||null,nonregional_verified:verifiedOther.length||null,unresolved_controls:relevant.filter(x=>x.classification==="unresolved").length||null,classified_known_subset:knownClassified||null,independent_eligible_denominator:null,coverage:null,regional_share_comparable:null,regional_funded_confirmed_lower_bound:funded.length||null,nonregional_funded_confirmed_lower_bound:verifiedOther.filter(x=>x.funded===true).length||null},module_bounds:bound(modules),core_bounds:bound(cores),broad_module_core_ratio:ratio(bound(modules),bound(cores)),matched_core_comparisons:byCore,eligibility:"insufficient_unbiased_module_exposure"}];
}));
const variants=[{id:"no_penalty",strength:0,cap:0},{id:"moderate",strength:24,cap:.05},{id:"sensitivity",strength:12,cap:.10}];
function penalty(cohort,variant){
 if(!cohort||!variant.cap)return {factor:1,posterior:null,delta:null};
 const {checked,total,regional,popular_nonregional,peer_rate,comparability_verified,no_theme_selection}=cohort;
 if(!Number.isInteger(checked)||checked<10||!Number.isInteger(total)||checked>total||checked/total<.8||!Number.isInteger(regional)||regional<0||regional>checked||popular_nonregional<3||popular_nonregional>checked-regional||!Number.isFinite(peer_rate)||peer_rate<=0||peer_rate>=1||!comparability_verified||!no_theme_selection)return {factor:1,posterior:null,delta:null};
 const posterior=(variant.strength*peer_rate+regional)/(variant.strength+checked);
 const delta=(posterior-peer_rate)/peer_rate;
 return {factor:1+Math.max(-variant.cap,Math.min(0,delta)),posterior,delta};
}
const order=(rows,val)=>{const a=rows.map(x=>[x.id,val(x)]).filter(x=>x[1]!==null).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));return a.map((x,i)=>[x[0],1+(a.filter(y=>y[1]>x[1]).length+(a.filter(y=>y[1]===x[1]).length-1)/2)]);};
const packs=variants.map(variant=>({variant,scenarios:corrected.scenarios.map(s=>{
 const rows=s.rows.map(x=>{
  const cohort=audit.matched_cohorts.find(y=>y.id===x.id);
  const a=[0,1,2].map(k=>{
   const axis=x.axes[k], adj=penalty(cohort?.axes?.[k],variant);
   const p=axis.p_effective===null?null:axis.p_effective*adj.factor;
   return {p,factor:adj.factor,posterior:adj.posterior,D:axis.D===null?null:axis.D*adj.factor,U:axis.U===null?null:axis.U*adj.factor};
  });
  return {id:x.id,a,population:x.M};
 });
 const ranks=[0,1,2].map(k=>new Map(order(rows,x=>x.a[k].U)));
 const common=rows.filter(x=>x.a.every(y=>y.U!==null));
 const cr=[0,1,2].map(k=>new Map(order(common,x=>x.a[k].U)));
 const overall=new Map(order(common,x=>-cr.reduce((n,map)=>n+map.get(x.id),0)/3));
 return {label:s.parameters.label,ordered_play_now:[...ranks[2].keys()],ordered_overall:[...overall.keys()],rows:rows.map(x=>({...x,ranks:ranks.map(a=>a.get(x.id)??null),overall:overall.get(x.id)??null}))};
})}));
const baseline=new Map(prior.rows.map(x=>[x.id,x]));
const comparisons=v2.scenarios.map((s,j)=>({label:s.parameters.label,rows:s.rows.map((x,i)=>{
 const b=baseline.get(x.id)?.scenarios?.[j], c=packs[1].scenarios[j].rows[i];
 return {id:x.id,name:x.name,overall:[b?.overall_place??null,x.overall_rank,c.overall],ranks:[b?.ranks??[null,null,null],x.ranks,c.ranks],M:[b?.M??null,x.M,x.M],T:[b?.T??null,x.T,x.T],R:[b?.R??null,x.R,x.R],C:[b?.C??null,x.C,x.C],N_proposed:x.core_N_used,axes:x.axes.map((a,k)=>({p:[b?.p?.[k]??null,a.p_effective,c.a[k].p],D:[b?.D?.[k]??null,a.D,c.a[k].D],U:[b?.U?.[k]??null,a.U,c.a[k].U]}))};
})}));
const fixture={checked:10,total:12,regional:1,popular_nonregional:3,peer_rate:.25,comparability_verified:true,no_theme_selection:true};
return {proposal_id:"HX-RSR-CF-HEX-RANK-20261223-v3",status:"awaiting_owner_approval",version:3,coverage:inputs.coverage,variant_recommended:"moderate",negative_applicable_systems:audit.matched_cohorts.map(x=>x.id),comparisons,evidence,scenarios:packs,sensitivity_fixture:variants.map(v=>({variant:v.id,inputs:fixture,...penalty(fixture,v)}))};
};
const validate = (m,v2)=>{
 if(m.coverage.reviewed_unique!==426382||m.coverage.known_unique!==768527||m.negative_applicable_systems.length!==0) throw Error("Scope mismatch");
 const a=m.scenarios[1].scenarios[1],b=m.comparisons[1].rows;
 if(a.ordered_play_now.length!==96||a.ordered_overall.length!==87||a.ordered_overall.join()!==v2.scenarios[1].ordered_overall.join())throw Error("Unexpected ranking size/order");
 if(m.scenarios.some(p=>p.scenarios.some(s=>s.rows.some(x=>x.a.some(y=>y.factor!==1))))||m.sensitivity_fixture.map(x=>x.factor).join()!=="1,0.95,0.9")throw Error("Evidence gate mismatch");
 const li=b.find(x=>x.id==="LITM");if(li.ranks[1][2]!==11||li.ranks[2][2]!==12||Math.abs(li.axes[2].U[2]-188.4)>1e-8||li.axes[0].p[2]!==null)throw Error("Mixed offer correction mismatch");
};
const patched = inputs.ledger.map(row => {
 const changes = audit.corrections.filter(x => x.key === row.key);
 for (const change of changes) assert.equal(row[change.field], change.old);
 return {...row, ...Object.fromEntries(changes.map(x => [x.field, x.value]))};
});
const corrected = recalculateV2(baseline, patched, inputs.qualitative);
const model = calculateV3(prior, baseline, inputs, audit, corrected);
validate(model, prior);
assert.deepEqual(model, read("ranking.json"));
process.stdout.write("Verified v3 complete rankings, candidate correction, evidence gate and sensitivity.\n");
