import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const calculate = (v4,audit)=>{
const eligible=new Set(["core","optional_core","official_family_optional","edition_family","licensed_format","official_format"]);
const order=(rows,pick)=>{const a=rows.map(x=>[x.id,pick(x)]).filter(x=>x[1]!==null).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));return a.map(x=>[x[0],1+(a.filter(y=>y[1]>x[1]).length+(a.filter(y=>y[1]===x[1]).length-1)/2)]);};
const variants=v4.variants.map(s=>{
 const admitted=s.rows.filter(x=>eligible.has(audit[x.id]?.status));
 const axisMaps=[0,1,2].map(k=>new Map(order(admitted,x=>x.axes[k].U)));
 const common=admitted.filter(x=>!["licensed_format","official_format"].includes(audit[x.id].status)&&x.axes.every(y=>y.U!==null));
 const cr=[0,1,2].map(k=>new Map(order(common,x=>x.axes[k].U)));
 const overall=new Map(order(common,x=>-cr.reduce((n,map)=>n+map.get(x.id),0)/3));
 return {label:s.label,overall_order:[...overall.keys()],ready_order:[...axisMaps[2].keys()],rows:s.rows.map(x=>{
  const status=audit[x.id]?.status??"outside_targeted_pass";
  const admitted=eligible.has(status);
  return {...x,admitted,scope_audit:status,v4:{overall:x.overall,ranks:x.ranks},ranks:axisMaps.map(a=>a.get(x.id)??null),overall:overall.get(x.id)??null,
   change_reason:!admitted?(audit[x.id]?.uncertainty??"Не входила в целевой корпус проверки."):(x.overall!==(overall.get(x.id)??null)||x.ranks[2]!==(axisMaps[2].get(x.id)??null)?"Пересчёт мест среди проверенных строк, баллы v4 сохранены.":"Место и баллы v4 сохранены.")};
 })};
});
return {version:5,status:"awaiting_owner_approval",proposal_id:"HX-RSR-CF-HEX-RANK-20261223-v5",coverage:v4.coverage,range:"Focused admission ranking, all other numerical rows retained as v4 context",spotlight:{id:"LITM_BTW",symbol:"★",v4_ready_rank:41,reason:"Пример гекскроула поверх нарративной системы для исследования адаптации к Fate",affects_score:false},variants};
};
const validate = (m,v4,audit)=>{
 if(m.spotlight.v4_ready_rank!==41||m.spotlight.symbol!=="★"||m.spotlight.affects_score)throw Error("Spotlight mismatch");
 if(m.coverage.reviewed_unique!==v4.coverage.reviewed_unique||m.coverage.known_unique!==v4.coverage.known_unique)throw Error("Coverage changed");
 for(const [i,s] of m.variants.entries()){
  const b=v4.variants[i], inputs=new Map(b.rows.map(x=>[x.id,x]));
  if(s.rows.length!==b.rows.length||s.overall_order.length!==25||s.ready_order.length!==30)throw Error("Incomplete comparison");
  for(const id of [...s.overall_order.slice(0,20),...s.ready_order.slice(0,20)]){
   const evidence=audit[id];if(!evidence?.sources?.length||!evidence.edition||!evidence.locator||!evidence.operation||!s.rows.find(x=>x.id===id).admitted)throw Error("Unverified top-20 row "+id);
  }
  for(const x of s.rows){const before=inputs.get(x.id);if(JSON.stringify(x.axes)!==JSON.stringify(before.axes)||x.M!==before.M||(!x.admitted&&(x.overall!==null||x.ranks.some(v=>v!==null))))throw Error("Unauthorized numerical or scope change "+x.id);}
 }
};
const v4 = read("../final-2026-12-23-v4/ranking.json");
const audit = read("evidence.json");
const result = calculate(v4,audit);
validate(result,v4,audit);
assert.deepEqual(result,read("ranking.json"));
process.stdout.write("Verified both top-20 tables, unchanged scores, complete comparison and unweighted spotlight.\n");
