import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const calculate = (config,v3,v2,baseline)=>{
const order=(rows,pick)=>{const a=rows.map(x=>[x.id,pick(x)]).filter(x=>x[1]!==null).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));return a.map(x=>[x[0],1+(a.filter(y=>y[1]>x[1]).length+(a.filter(y=>y[1]===x[1]).length-1)/2)]);};
const modes=config.modes;
function format(f,i,qOverride){
 const z=modes[i],template=baseline.rows.find(x=>x.id==="CROWS").scenarios[i];
 const q=f.mixed?(qOverride??z.q):1;
 const N=q>0?q*f.n:null, M=N===null?null:N*z.K*z.G;
 const axis=score(z.ready,M,template.T,template.R,template.C);
 return {id:f.id,parent:f.from,title:f.title,role:f.role,N_gross:f.n,q,N,M,K:z.K,G:z.G,T:template.T,R:template.R,C:template.C,axes:[empty(),empty(),axis],source:f.url};
}
function empty(){return {p:null,D:null,U:null};}
function score(p,M,T,R,C){if(M===null||p===null)return empty(); const D=M*p*T;return {p,D,U:D*R*C};}
function smooth(p,b,M,w){return p+(1-p)*(-Math.expm1(-w*b/M));}
const variants=v3.scenarios.find(x=>x.variant.id==="moderate").scenarios.map((s,i)=>{
 const mode=modes[i], map=new Map(s.rows.map(x=>[x.id,x]));
 const src=new Map(v2.scenarios[i].rows.map(x=>[x.id,x])), comp=new Map(v3.comparisons[i].rows.map(x=>[x.id,x]));
 const rows=s.rows.map(x=>{
  const e=src.get(x.id), old=comp.get(x.id);
  let axes=x.a.map(a=>({p:a.p,D:a.D,U:a.U}));
  const M=e.M, T=e.T, R=e.R, C=e.C;
  const excluded=config.excluded_from_rank[x.id]??null;
  if(excluded)axes=[empty(),empty(),empty()];
  if(x.id==="ROP"){const p=e.axes[2].p_prior, B=config.rop_backers*mode.K*mode.G;axes[2]=score(smooth(p,B,M,mode.w),M,T,R,C);}
  if(x.id==="FL"){axes=[0,1,2].map(k=>score(e.axes[k].p_prior,M,T,R,C));}
  return {id:x.id,title:old.name,role:excluded?"scope_unranked":config.positive_controls[x.id]?"checked_core_or_rule_family":"legacy_scope_not_readjudicated",scope_basis:excluded??config.positive_controls[x.id]??null,context_M:M,M:excluded?null:M,T,R,C,axes,approved:{ranks:old.ranks[0],overall:old.overall[0],axes:old.axes.map(a=>({p:a.p[0],D:a.D[0],U:a.U[0]}))},v3:{ranks:x.ranks,overall:x.overall,axes:x.a.map(a=>({p:a.p,D:a.D,U:a.U}))}};
 });
 for(const f of config.formats){const n=format(f,i);rows.push({...n,approved:{ranks:[null,null,null],overall:null},v3:{ranks:[null,null,null],overall:null},parent_v3:comp.get(f.from).ranks[2]});}
 const ranks=[0,1,2].map(k=>new Map(order(rows,x=>x.axes[k].U)));
 const common=rows.filter(x=>x.role!=="official_format"&&x.role!=="licensed_format"&&x.axes.every(y=>y.U!==null));
 const cr=[0,1,2].map(k=>new Map(order(common,x=>x.axes[k].U)));
 const overall=new Map(order(common,x=>-cr.reduce((n,map)=>n+map.get(x.id),0)/3));
 for(const x of rows){x.ranks=ranks.map(a=>a.get(x.id)??null);x.overall=overall.get(x.id)??null;}
 return {label:mode.label,mode,rows,ready_order:[...ranks[2].keys()],overall_order:[...overall.keys()],core_ready_order:[...ranks[2].keys()].filter(id=>!config.formats.some(f=>f.id===id)),formats_only:config.formats.map(f=>f.id),third_party_observations:config.third_party.map(f=>format(f,i))};
});
const sensitivity=[.25,.5,1].map(w=>({w,rows:["DCC","MORK","ROP"].map(id=>{
 const v=v2.scenarios[1].rows.find(r=>r.id===id), a=v.axes[2]; 
 const p=smooth(a.p_prior,a.module_proxy_before_union,v.M,w);
 return {id,prior:a.p_prior,M:v.M,module_equivalent:a.module_proxy_before_union,v3_hard:a.p_effective,soft:p,...score(p,v.M,v.T,v.R,v.C),applicability:id==="ROP"?"adopted_geometry":"counterfactual_not_applicable_to_core"};
 })}));
const q_zero=config.formats.map(f=>format(f,1,0));
return {version:4,proposal_id:"HX-RSR-CF-HEX-RANK-20261223-v4",status:"awaiting_owner_approval",coverage:v3.coverage,negative_signal:"v3 retained, no eligible negative evidence",variants,sensitivity,q_zero};
};
const validate = (m,v3)=>{
 const r=m.variants[1], rows=r.rows;
 if(m.coverage.reviewed_unique!==v3.coverage.reviewed_unique||m.coverage.known_unique!==v3.coverage.known_unique)throw Error("Coverage changed");
 if(m.variants.some(s=>s.overall_order.length!==80||s.ready_order.length!==90||s.core_ready_order.length!==88))throw Error("Incomplete rankings");
 const f=rows.find(x=>x.id==="LITM_BTW"), p=rows.find(x=>x.id==="ROP");
 if(f.N!==946||f.M!==2838||f.axes[2].p!==.45||f.ranks[2]!==41||f.overall!==null||p.ranks[2]!==38||Math.abs(p.axes[2].p-.6205321718845606)>1e-10)throw Error("Scoped recalculation differs");
 if(rows.find(x=>x.id==="DCC_PURPLE").ranks[2]!==43||rows.filter(x=>x.role==="scope_unranked").some(x=>x.ranks.some(y=>y!==null)||x.M!==null))throw Error("Scope leakage");
 if(m.q_zero.some(f=>f.M!==null||f.axes[2].p!==null))throw Error("Missing signal assigned a value");
 if(m.variants.some(s=>s.rows.some(x=>x.axes.some(y=>y.U!==null&&(!Number.isFinite(y.U)||y.p>1||y.p<0)))))throw Error("Out-of-range parameters");
};
const version3 = read("../final-2026-12-23-v3/ranking.json");
const result = calculate(read("evidence.json"), version3, read("../final-2026-12-23-v2/ranking.json"), read("../../../market/three-scenario-ranking-2026-11-15.json"));
validate(result, version3);
assert.deepEqual(result,read("ranking.json"));
process.stdout.write("Verified 80 overall and 90 ready-play places per calibration.\n");
