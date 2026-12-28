import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
const audit=JSON.parse(readFileSync(process.argv[2],"utf8"));
const text=path=>path.endsWith(".gz")?gunzipSync(readFileSync(path)).toString("utf8"):readFileSync(path,"utf8");
const rows=source=>source.trim().split("\n").filter(Boolean).map(JSON.parse);
const holds=rows(text(audit.original_hold_ref));
const sources=new Map();
const seen=new Set();
const label=x=>x.normalize("NFC").trim().replace(/\s+/g," ").replace(/[’‘]/g,"'");
const route=x=>x?.replace(/^https?:\/\/(www\.)?/,"").replace(/\/$/,"");
for(const verdict of process.argv.slice(3).flatMap(path=>rows(text(path)))){
 const h=holds.find(x=>x.native_id===verdict.native_id);
 assert.ok(h && h.reason==="no_verified_single_deliverable_and_cost");
 assert.ok(!seen.has(h.native_id) && !holds.some(x=>x.native_id!==h.native_id && (route(x.canonical_url)===route(h.canonical_url) || label(x.title).toLowerCase()===label(h.title).toLowerCase())));
 seen.add(h.native_id);
 if(!sources.has(h.archive)) sources.set(h.archive,JSON.parse(text(h.archive)));
 const r=sources.get(h.archive)[verdict.source_page-1].projects[verdict.source_row-1];
 assert.equal(r.id,h.native_id);
 assert.ok(r.finished);
 assert.equal(r.date_start,h.launch_utc);
 assert.equal(route(r.absolute_url),route(h.canonical_url));
 assert.equal(label(r.name_fr),label(h.title));
 assert.equal(label(r.subtitle_fr),label(h.pitch));
 for(const key of ["archive","body_hash","original_file","original_file_sha256","original_row","offset","title","pitch"]) assert.equal(verdict[key],h[key]);
}
assert.equal(seen.size,audit.verified);
console.log(seen.size);
