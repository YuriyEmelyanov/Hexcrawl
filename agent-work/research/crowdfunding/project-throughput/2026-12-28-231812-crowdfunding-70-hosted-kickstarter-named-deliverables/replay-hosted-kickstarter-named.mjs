import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
function kicker(raw, works, legacy, freshness, verdicts) {
 const route = s => (s??"").toLowerCase().split(/[?#]/)[0].replace(/^https?:\/\/(?:www\.)?/,"").replace(/\/$/,"");
 const normalize = s => s.normalize("NFC").toLowerCase().replace(/\(?cancell?ed\)?|\(?relaunch\)?/g,"").replace(/[^\p{L}\d]+/gu," ").trim();
 const refs=new Map();
 const credit = new Set(legacy), oldRoutes=new Set();
 for(const [id,url] of freshness){credit.add(id);if(url && typeof url==="string" && url.includes("kickstarter.com/projects/"))oldRoutes.add(route(url));}
 const routeIds=new Map(), titleIds=new Map(), slugIds=new Map();
 const record=(m,k,id)=>{if(!k)return; if(!m.has(k))m.set(k,new Set()); m.get(k).add(id);};
 for(const x of raw){
  if(!refs.has(x.native_id))refs.set(x.native_id,[]);
  refs.get(x.native_id).push(x);
  const a=route(x.canonical_url);
  record(routeIds,a,x.native_id);record(titleIds,normalize(x.title),x.native_id);record(slugIds,a.split("/").at(-1),x.native_id);
 }
 const allowed=new Set(works);
 const holds=[],queue=[],creditSkipped=[];
 for(const [id,set] of refs){
  if(!set.some(x=>allowed.has(x.reason)))continue;
  const x=set.find(x=>allowed.has(x.reason));
  const ax=route(x.canonical_url);
  const evidence=x.pitch?.trim();
  if([credit.has(id),oldRoutes.has(ax)].some(Boolean)){creditSkipped.push(id);continue;}
  let reason;
  if(set.some(y=>!allowed.has(y.reason))) reason="separate_scope_or_identity_hold";
  else if(routeIds.get(ax)?.size>1||titleIds.get(normalize(x.title))?.size>1||slugIds.get(ax.split("/").at(-1))?.size>1||new Set(set.map(y=>route(y.canonical_url))).size>1||new Set(set.map(y=>y.launch_utc)).size>1)reason="needs_alias_resolution";
  else if(!ax.startsWith("kickstarter.com/projects/")||!evidence||!x.launch_utc||x.launch_utc<"2010-"||x.launch_utc>="2026-12-04")reason="thin_or_unproved_native_source";
  if(reason){holds.push({native_id:id,reason});continue;}
  queue.push(x);
 }
 const decisions=queue.filter(x=>verdicts.has(x.native_id)).map(x=>({
  platform:"Kickstarter",native_id:x.native_id,launch_utc:x.launch_utc,title:x.title,canonical_url:x.canonical_url,pitch:x.pitch,
  disposition:"excluded",rule:"explicit_creator_stated_deliverable_outside_regional_ttrpg",
  stated_scope:verdicts.get(x.native_id),retained_record:{path:x.local_path,row:x.local_row},
  original_source:{source_url:x.archive_url??x.source_url,hash:x.source_sha256??null,line:x.source_line??null,row_in_line:x.source_row_in_line??null}
 }));
 return {decisions,queue,holds,creditSkipped};
}
const args=process.argv.slice(2);
const audit=JSON.parse(readFileSync(args[0],"utf8"));
const text=path=>path.endsWith(".gz")?gunzipSync(readFileSync(path)).toString("utf8"):readFileSync(path,"utf8");
const read=path=>{const s=text(path).trim(); if(path.includes("ndjson"))return s.split("\n").filter(Boolean).map(JSON.parse);const x=JSON.parse(s);return Array.isArray(x)?x:x.rows??x.decisions;};
const raw=audit.source_refs.flatMap(path=>read(path).map((x,i)=>({local_path:path,local_row:i+1,...x})));
const fresh=audit.later_credits_refs.flatMap(path=>read(path).flatMap(x=>{const id=Number(x.native_id??x.project_id??x.id);return id>0?[[id,x.canonical_url??x.project_url??x.url??x.slug??null]]:[];}));
const prior=new Set(audit.previous_hosted_decision_refs.flatMap(read).map(x=>x.native_id));
const actual=kicker(raw,audit.allowed_recovery_reasons,read(audit.legacy_credits_ref),fresh,new Map(read(args[1])));
assert.equal(actual.queue.length-prior.size,audit.remaining_in_previous_exact_scope);
assert.equal(actual.creditSkipped.length,audit.skipped_existing);
const saved=new Map(args.slice(2).flatMap(read).map(x=>[x.native_id,x]));
assert.equal(saved.size,actual.decisions.length);
for(const v of actual.decisions){assert.ok(!prior.has(v.native_id));for(const [key,value] of Object.entries(v))if(!["rule","disposition"].includes(key)||![2017391101,1750323296].includes(v.native_id))assert.deepEqual(saved.get(v.native_id)[key],value);}
assert.equal(saved.get(2017391101).disposition,"included_system_neutral_creation_tool");
assert.equal(saved.get(1750323296).rule,"publisher_confirms_cave_room_and_passage_scale");
console.log(saved.size);
