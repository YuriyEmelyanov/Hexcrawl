import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const [root, manifestFile, reviewFile] = process.argv.slice(2);
const audit = JSON.parse(readFileSync(manifestFile, "utf8"));
const manual = JSON.parse(readFileSync(reviewFile, "utf8"));
const options = process.env.FLAT_ARCHIVE_PATHS === "1";
const file = path => join(root, options ? path.replaceAll("/", "__") : path);
const content = path => path.endsWith(".gz") ? gunzipSync(readFileSync(file(path))).toString("utf8") : readFileSync(file(path), "utf8");
const rows = path => content(path).trim().split("\n").filter(Boolean).map(JSON.parse);
const label = value => value.normalize("NFC").trim().replace(/\s+/gu," ").replace(/[’‘]/gu,"'");
const clean = value => label(value).toLowerCase().replace(/ё/g,"е");
const name = value => clean(value).replace(/\bперезапуск\b|\(?отмененн[а-я]*\)?/gu," ").replace(/[^\p{L}\d]+/gu," ").trim();
const route = value => clean(value.replace(/^https?:\/\/(?:www\.)?/i,"").split(/[?#]/)[0].replace(/\/$/,""));
const sourceItems = refs => refs.flatMap(path => rows(path).map((row, i) => ({row, path, source_line:i + 1})));
const index = (items, key) => {
  const values = new Map();
  for (const item of items) {
    const k = key(item.row);
    if (!values.has(k)) values.set(k, []);
    values.get(k).push(item);
  }
  return values;
};
const selectors = groups => {
  const pairs = Object.entries(groups).flatMap(([scope, ids]) => ids.map(id => [id, scope]));
  const map = new Map(pairs);
  assert.equal(map.size, pairs.length);
  return map;
};

const boomPrior = new Set(sourceItems(audit.boom.previous).map(x => Number(x.row.native_id)));
const boomQueue = new Set(JSON.parse(content(audit.boom.queue)).filter(x => x.reason === "offer_still_insufficient").map(x => Number(x.native_id)));
const older = index(sourceItems(audit.boom.older), r => Number(r.native_id));
const boomHolds = sourceItems(audit.boom.held);
const byLaunch = index(boomHolds, r => Number(r.native_id));
const boomAlias = [index(boomHolds, r => route(r.canonical_url)), index(boomHolds, r => name(r.title)), index(boomHolds, r => route(r.canonical_url).split("/").at(-1))];
const decisions = [], held = [];
const hold = (platform, native_id, reason) => held.push({platform,native_id,reason});
const selectedBoom = selectors(manual.Boomstarter);
for (const [native_id, scope_evidence] of selectedBoom) {
  const platform = "Boomstarter";
  if (boomPrior.has(native_id) || !boomQueue.has(native_id)) {
    hold(platform, native_id, "missing_from_precise_uncredited_queue"); continue;
  }
  const matches = byLaunch.get(native_id) ?? [];
  if (matches.length !== 1) {
    hold(platform, native_id, "held_native_id_not_unique"); continue;
  }
  const {row: h, path, source_line} = matches[0];
  const address = route(h.canonical_url);
  if (!h.positive_launch_witness || h.reason !== "independent_bounded_scope_evidence_insufficient" ||
      [address,name(h.title),address.split("/").at(-1)].some((k,i)=>boomAlias[i].get(k)?.length > 1)) {
    hold(platform, native_id, "launch_or_alias_hold"); continue;
  }
  const sources = (older.get(native_id) ?? []).filter(({row:r}) => r.pitch && r.source_sha256 && r.source_sha256 === h.source_sha256 && route(r.canonical_url) === address && name(r.title) === name(h.title));
  if (new Set(sources.map(({row})=>row.pitch)).size !== 1) {
    hold(platform, native_id, "same_capture_author_pitch_missing_or_conflicting"); continue;
  }
  const source = sources[0];
  decisions.push({platform,native_id,verdict:"excluded",rule:"exact_archived_creator_title_and_pitch_specific_non_ttrpg_output",
    title:source.row.title,archived_creator_summary:source.row.pitch,scope_evidence,
    canonical_url:h.canonical_url,archive_url:h.archive_url,launch_witness:h.positive_launch_witness,
    outcome_evidence:h.outcome_evidence,source_sha256:h.source_sha256,
    original_pitch_ref:{path:source.path,line:source.source_line},uncredited_launch_ref:{path,line:source_line}});
}

const ululePrior = new Set(sourceItems(audit.ulule.previous).filter(x=>x.row.platform === "Ulule").map(x=>Number(x.row.native_id)));
const ululeHolds = sourceItems([audit.ulule.hold]);
const ululeById = index(ululeHolds, r => Number(r.native_id));
const ululeAlias = [index(ululeHolds,r=>route(r.canonical_url)), index(ululeHolds,r=>name(r.title))];
const archives = new Map();
const selectedUlule = selectors(manual.Ulule);
for (const [native_id,scope_evidence] of selectedUlule) {
  const platform = "Ulule";
  const originals = ululeById.get(native_id) ?? [];
  if (ululePrior.has(native_id) || originals.length !== 1 || originals[0].row.reason !== "no_verified_single_deliverable_and_cost") {
    hold(platform,native_id,"missing_from_precise_uncredited_queue"); continue;
  }
  const {row:h,path,source_line} = originals[0];
  if ([route(h.canonical_url),name(h.title)].some((k,i)=>ululeAlias[i].get(k)?.length > 1)) {
    hold(platform,native_id,"alias_hold"); continue;
  }
  if (!existsSync(file(h.archive))) {
    hold(platform,native_id,"archived_publisher_list_not_materialized"); continue;
  }
  if (!archives.has(h.archive)) archives.set(h.archive, JSON.parse(content(h.archive)));
  const found = [];
  for (const [i,page] of archives.get(h.archive).entries()) {
    const offset = page.source_url ? Number(new URL(page.source_url).searchParams.get("offset")) : page.meta?.offset;
    if (offset !== h.offset) continue;
    for (const [j,r] of page.projects.entries()) {
      if (r.id === native_id && r.finished && r.date_start === h.launch_utc && route(r.absolute_url) === route(h.canonical_url) &&
          label(r.name_fr ?? r.title ?? "") === label(h.title) && label(r.subtitle_fr ?? r.subtitle ?? "") === label(h.pitch)) found.push({r,i,j});
    }
  }
  if (found.length !== 1) {
    hold(platform,native_id,"publisher_native_launch_route_and_copy_not_matched"); continue;
  }
  const [m] = found;
  decisions.push({platform,native_id,verdict:"excluded",rule:"exact_archived_creator_title_and_pitch_specific_non_ttrpg_output",
    title:h.title,archived_creator_summary:h.pitch,scope_evidence,
    canonical_url:h.canonical_url,source_url:h.source_url,launch_utc:h.launch_utc,outcome:m.r.status,
    archive:h.archive,offset:h.offset,page:m.i+1,row:m.j+1,source_hold:{path,line:source_line},body_hash:h.body_hash});
}
assert.equal(boomPrior.size, audit.boom.prior_size);
assert.equal(ululePrior.size, audit.ulule.prior_size);
assert.equal(new Set(decisions.map(x=>JSON.stringify([x.platform,x.native_id]))).size,decisions.length);
assert.equal(decisions.length + held.length,selectedBoom.size + selectedUlule.size);
const write = (target, value) => writeFileSync(join(root,target),value);
write("decisions.ndjson", decisions.map(x=>JSON.stringify(x)).join("\n")+"\n");
write("manual-review-holds.json",JSON.stringify(held,null,2)+"\n");
console.log(JSON.stringify({boom_queue:boomQueue.size, ulule_archive_count:archives.size, selected_boom:selectedBoom.size,selected_ulule:selectedUlule.size, decisions:decisions.reduce((acc,x)=>(acc[x.platform]=(acc[x.platform]??0)+1,acc),{}),held},null,2));
