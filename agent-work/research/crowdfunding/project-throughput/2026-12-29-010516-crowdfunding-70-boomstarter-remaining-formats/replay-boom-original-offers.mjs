import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import assert from "node:assert/strict";

function reconcileArchiveOffers(olderShards, heldShards, manual, priorRows) {
 const byId=new Map(), byRoute=new Map(), byName=new Map(), bySlug=new Map();
 const normalize=s=>s.toLowerCase().replace(/ё/g,"е");
 const normalizeName=s=>normalize(s).replace(/\(?отмененн[а-я]*\)?|\(?перезапуск\)?/gu," ").replace(/[^\p{L}\d]+/gu," ").trim();
 const route=s=>normalize(s.replace(/^https?:\/\/(?:www\.)?/i,"").split(/[?#]/)[0].replace(/\/$/,""));
 const remember=(index,key,id)=>{if(!key)return;if(!index.has(key))index.set(key,new Set());index.get(key).add(id);};
 const pendingAlias=(index,key)=>index.get(key)?.size>1;
 for(const {path,rows} of heldShards) for(let i=0;i<rows.length;i++){const r=rows[i],id=Number(r.native_id),address=route(r.canonical_url); if(byId.has(id))throw Error("Duplicate ID in carry-forward holds: "+id);byId.set(id,{r,path,i});remember(byRoute,address,id);remember(byName,normalizeName(r.title),id);remember(bySlug,address.split("/").at(-1),id);}
 for(const r of priorRows){
   const id=Number(r.native_id), address=route(r.canonical_url);
   remember(byRoute,address,id); remember(byName,normalizeName(r.title),id);
   remember(bySlug,address.split("/").at(-1),id);
 }
 const original=new Map(), ambiguous=new Map();
 for(const {path,rows} of olderShards) for(let i=0;i<rows.length;i++){
    const r=rows[i], id=Number(r.native_id), h=byId.get(id);
    if(!h || !r.pitch || !r.source_sha256 || r.source_sha256!==h.r.source_sha256 ||
      route(h.r.canonical_url)!==route(r.canonical_url) || normalizeName(r.title)!==normalizeName(h.r.title)) continue;
    const prev=original.get(id);
    if(prev && prev.r.pitch!==r.pitch)ambiguous.set(id,"two_incompatible_retained_verbatim_pitches_for_same_capture");
    if(!prev)original.set(id,{r,path,i});
 }
 const decisions=[], holds=[];
 for(const [id,finding] of manual){
   const o=original.get(id), h=byId.get(id);
   const address=h&&route(h.r.canonical_url);
   const reason=!o || !h ? "exact_current_hold_and_retained_scope_not_joined":
       !h.r.positive_launch_witness?"missing_platform_launch_evidence":
       h.r.reason!=="independent_bounded_scope_evidence_insufficient"?"previous_identity_or_scope_hold":
       pendingAlias(byRoute,address)||pendingAlias(byName,normalizeName(o.r.title))||pendingAlias(bySlug,address.split("/").at(-1))?"additional_candidate_identity_needs_alias_review":
       ambiguous.get(id);
   if(reason){holds.push({native_id:id,platform:"Boomstarter",reason,title:o?.r.title,canonical_url:h?.r.canonical_url}); continue;}
   decisions.push({platform:"Boomstarter",native_id:id,verdict:"excluded",rule:"exact_archived_creator_title_and_pitch_specific_non_ttrpg_output",
     title:o.r.title,canonical_url:h.r.canonical_url,archive_url:h.r.archive_url,source_url:h.r.archive_url,
     launch_witness:h.r.positive_launch_witness,outcome_evidence:h.r.outcome_evidence,source_sha256:h.r.source_sha256,
     archived_creator_summary:o.r.pitch,scope_evidence:finding,original_pitch_ref:{path:o.path,line:o.i+1},
     uncredited_launch_ref:{path:h.path,line:h.i+1},source_versions:h.r.checked_source_versions});
 }
 return {decisions,holds,unique_current_holds:byId.size,exact_joins:original.size};
}

const [repo, output] = process.argv.slice(2);
const flat = process.env.FLAT_ARCHIVE_PATHS === "1";
const file = path => join(repo, flat ? path.replaceAll("/", "__") : path);
const text = path => path.endsWith(".gz") ? gunzipSync(readFileSync(file(path))).toString("utf8") : readFileSync(file(path),"utf8");
const rows = path => text(path).trim().split("\n").filter(Boolean).map(JSON.parse);
const json = path => JSON.parse(readFileSync(join(output,path),"utf8"));
const write = (name, value) => writeFileSync(join(output,name), value);
const source = paths => paths.map(path => ({path,rows:rows(path)}));
const input = json("boom-inputs.json");
const priorRows = input.prior_refs.flatMap(rows).filter(x=>x.platform==="Boomstarter");
const prior = new Set(priorRows.map(x=>Number(x.native_id)));
const queue = new Map(JSON.parse(text(input.queue)).filter(x=>!prior.has(x.native_id)).map(x=>[x.native_id,x.reason]));
assert.equal(prior.size,input.expected_prior);
assert.equal(queue.size,input.expected_remaining);
const manual = readFileSync(join(output,"boom-verdicts.tsv"),"utf8").trim().split("\n").map(row=>{
  const [id, evidence] = row.split("\t");
  assert.ok(evidence, id);
  return [Number(id), evidence];
});
assert.equal(manual.length,new Set(manual.map(x=>x[0])).size);
const selectors = manual.filter(([id])=>queue.get(id)==="offer_still_insufficient");
const notAllowed = manual.filter(([id])=>queue.get(id)!=="offer_still_insufficient").map(([id])=>({native_id:id,reason:"prior_credit_or_scope_hold"}));
const result = reconcileArchiveOffers(source(input.older),source(input.held),selectors,priorRows);
assert.equal(result.decisions.length+result.holds.length+notAllowed.length,manual.length);
assert.ok(result.decisions.every(x=>!prior.has(x.native_id)));
for (const x of result.decisions) queue.delete(x.native_id);
const audit={existing_population_delta:0, queue_before:input.expected_remaining, previous_distinct_credit_guard:prior.size, manual_verdicts:manual.length, new_reviewed:result.decisions.length, queue_after:queue.size, rejected:result.holds.length+notAllowed.length, exact_archive_join_size:result.exact_joins};
write("boom-decisions.ndjson", result.decisions.map(x=>JSON.stringify(x)).join("\n")+"\n");
write("boom-deferred.json", JSON.stringify([...result.holds,...notAllowed],null,2)+"\n");
write("boom-next-ids.json", JSON.stringify([...queue],null,2)+"\n");
write("boom-replay-audit.json", JSON.stringify(audit,null,2)+"\n");
console.log(audit);
