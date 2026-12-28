import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
function planVerify(files, reviews) {
 const rows=path=>files[path].trim().split("\n").filter(Boolean).map(JSON.parse);
 const sl=s=>{const m=String(s??"").match(/^https?:\/\/(?:www\.)?planeta\.ru\/campaigns\/([^/?#]+)\/?(?:[?#].*)?$/i);return m?.[1].toLowerCase()??null;};
 const label=s=>String(s??"").normalize("NFC").toLowerCase().replace(/ё/g,"е").replace(/\(?отмененн[а-я]*\)?|\(?перезапуск\)?/g,"").replace(/[^\p{L}\d]+/gu," ").trim();
 const paths=Object.keys(files);
 const attempts=paths.filter(p=>/\/(?:saved-attempt-\d\d-\d{4}|archive-attempts-230922|alternate-captures-\d{4})\.ndjson\.gz$/.test(p));
 const witness=paths.filter(p=>/in-scope-original-routes|alternate-captures-launch-witnesses/.test(p));
 const holds=paths.filter(p=>/startmen-exact-unresolved|alternate-captures-holds/.test(p));
 const prior=paths.filter(p=>p.endsWith("/planeta-startmen-decisions-0.ndjson.gz"));
 const ledger=paths.find(p=>p.endsWith("/planeta-charity.tsv.gz"));
 const already=new Set([...prior.flatMap(p=>rows(p).flatMap(x=>[sl(x.canonical_url),String(x.native_id).toLowerCase()])),...files[ledger].trim().split("\n").map(x=>x.split("\t")[0].toLowerCase())]);
 const scopes=new Map(), sources=new Map(), titleKeys=new Map(), trackKeys=new Map(), priorBlocks=new Map();
 const ins=(m,k,x)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(x);};
 for(const path of witness)rows(path).forEach((w,i)=>{
  const key=sl(w.canonical_url);
  if(w.platform==="Planeta.ru"&&key&&String(w.native_id).toLowerCase()===key&&w.archive_capture.slice(0,8)<="20190607")ins(scopes,key,{path,row:i+1,w});
 });
 for(const path of holds)rows(path).forEach((h,i)=>{
  const key=sl(h.canonical_url);
  if(h.platform==="Planeta.ru"&&key&&String(h.native_id).toLowerCase()===key)ins(priorBlocks,key,{path,row:i+1,h});
 });
 for(const path of attempts)rows(path).forEach((r,i)=>{
  const key=sl(r.canonical_url);
  if(r.platform==="Planeta.ru"&&key){ins(sources,key,{path,row:i+1,r});if(label(r.title))ins(titleKeys,label(r.title),key);ins(trackKeys,r.tracker_id,key);}
 });
 const decisions=[],queue=[],skip={};
 for(const [key,all] of sources){
  if(!priorBlocks.has(key))continue;
  const r=evaluate();
  if(typeof r==="string")skip[r]=(skip[r]??0)+1;
  else if(r){
    queue.push(r);
    if(reviews.has(key))decisions.push({...r,verdict:"excluded",rule:"positive_observed_launch_and_clear_tracked_original_offer_outside_regional_ttrpg",scope_evidence:reviews.get(key)});
  }
  function evaluate(){
   if(already.has(key))return "prior_review";
   if(!scopes.has(key))return "launch_not_enough";
   const old=priorBlocks.get(key);
   const usable=old.find(x=>["offer_still_insufficient","absent_or_too_short_original_offer"].includes(x.h.reason));
   if(!usable||old.some(x=>/alias|tabletop|multiple_product/.test(x.h.reason)))return "identity_or_scope_held";
   const scope=scopes.get(key);
   const c=[...all].sort((a,b)=>(b.r.pitch?.length??0)-(a.r.pitch?.length??0)).find(({r})=>r.status==="card_with_original_campaign_link"&&r.source_sha256&&r.http_status===200&&r.pitch?.trim().length>=45&&label(r.title).length>=4&&scope.some(({w})=>w.archive_url===r.archive_url&&w.archive_capture===r.archive_capture));
   if(!c)return "no_exact_pitch_with_launch_witness";
   if(new Set(titleKeys.get(label(c.r.title))).size>1||new Set(trackKeys.get(c.r.tracker_id)).size>1)return "title_or_tracker_multiple_routes";
   if(all.some(({r})=>/(?:настольн[а-я]* (?:ролев|игр)|(?:^|\s)нри(?:\s|$)|(?:^|\s)ролев[а-я]* игров|гекскро|hex.?crawl|dungeons|pathfinder|warhammer|перезапуск)/i.test(r.title+" "+r.pitch)))return "game_or_relaunch_signal";
   const w=scope.find(({w})=>w.archive_url===c.r.archive_url&&w.archive_capture===c.r.archive_capture);
   return {platform:"Planeta.ru",native_id:key,title:c.r.title,pitch:c.r.pitch,canonical_url:c.r.canonical_url,archive_url:c.r.archive_url,archive_capture:c.r.archive_capture,source_sha256:c.r.source_sha256,tracker_id:c.r.tracker_id,verified_launch_no_later_than:c.r.archive_capture.slice(0,8),original_scope_ref:{path:c.path,row:c.row},launch_witness_ref:{path:w.path,row:w.row},earliest_hold_ref:{path:usable.path,row:usable.row}};
  }
 }
 return {decisions,queue,skip};
}
const args=process.argv.slice(2);
const read=path=>path.endsWith(".gz")?gunzipSync(readFileSync(path)).toString("utf8"):readFileSync(path,"utf8");
const lines=path=>read(path).trim().split("\n").map(JSON.parse);
const audit=JSON.parse(read(args[0]));
const before=new Set(audit.previous_decisions.flatMap(lines).map(x=>x.native_id));
const check=planVerify(Object.fromEntries(audit.source_refs.map(p=>[p,read(p)])),new Map(JSON.parse(read(args[1]))));
const recorded=new Map(args.slice(2).flatMap(lines).map(x=>[x.native_id,x]));
assert.equal(check.queue.length-before.size,audit.remaining_in_previous_exact_scope);
assert.equal(check.decisions.length,audit.verified);
assert.equal(recorded.size,check.decisions.length);
for(const v of check.decisions){assert.ok(!before.has(v.native_id));assert.deepEqual(recorded.get(v.native_id),v);}
console.log(recorded.size);
