"""Reconcile newly proven fixed-deadline launches against the existing 7,216 failed launches."""
from collections import Counter, defaultdict
from datetime import datetime
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from native_archive import route

root=Path(__file__).parent
before=781567
previous_platform_floor=9995
past_ref="agent-work/research/crowdfunding/project-throughput/2026-12-29-123032-crowdfunding-70-boomstarter-archive-continuation/population-update.json"
overall_ref=past_ref
month=r"(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)"
terminal=re.compile(rf"Заверш[её]н[ао]?\s+\d{{1,2}}\s+{month}\s+20\d{{2}}",re.I)

def norm(title):
    return " ".join(re.findall(r"\w+",title.casefold().replace("ё","е")))

def rows(p):
    op=gzip.open if p.suffix==".gz" else open
    with op(p,"rt") as source:
        return [json.loads(x) for x in source if x.strip()]

failed={}
all_routes=defaultdict(set)
title_keys=defaultdict(set)
credited=set()
for b, name in [(77,"credit-ids.json")]+[(b,"credited-ids.json") for b in (77,79,80,81,82,83,88,93,99,102,108,110,111,113,115,116,117)]:
    credited.update(json.loads(Path(f"batch{b}",name).read_text()))
assert len(credited)==8833
known_inputs={}
for p in sorted(Path("batch77/source").glob("*disjoint-below-goal-launches-*.ndjson.gz")):
    known_inputs[p.name]=sha256(p.read_bytes()).hexdigest()
    for r in rows(p):
        i=r["native_id"]
        assert i not in failed
        failed[i]=r
        all_routes[route(r["canonical_url"])].add(i)
        title_keys[norm(r["title"])].add(i)
assert len(failed)==7216
past_additions={r["native_id"] for b in (110,111,113,115,116,117) for r in rows(Path(f"batch{b}/new-population.ndjson"))}
known_before=set(credited)|failed.keys()|past_additions
held_path=root/"population-held-ids.json"
held=set(json.loads(held_path.read_text())) if held_path.exists() else set()
for p in sorted(Path("batch70").glob("*221030*boomstarter-original-holds*.ndjson.gz")):
    for r in rows(p):
        all_routes[route(r["canonical_url"])].add(r["native_id"])
        title_keys[norm(r["title"])].add(r["native_id"])
prior_open={r["native_id"]:r for r in rows(root/"success-input.ndjson")}
copies=rows(root/"success-originals.ndjson")
prior_outcomes = {row["native_id"] for stage in (110,111,113,115,116,117)
                  for row in rows(Path(f"batch{stage}/success-originals.ndjson"))
                  if row.get("native_id") and row["native_id"] == row["expected_native_id"]
                  and row.get("outcome_evidence") == "successful"}
successful_ids = prior_outcomes | {row["native_id"] for row in copies
                  if row.get("native_id") and row["native_id"] == row["expected_native_id"]
                  and row.get("outcome_evidence") == "successful"}
audit=Counter()
novel={}
for record in copies:
    native=record["expected_native_id"]
    row=prior_open[native]
    if record.get("outcome_evidence")!="closed_fixed_goal_below_target":
        continue
    canonical=route(record["canonical_url"])
    if native in held:
        audit["possible_alias_held"]+=1
        continue
    if native in known_before:
        audit["already_counted_in_named_or_credit_history"]+=1
        continue
    if (canonical!=route(row["canonical_url"]) or native!=record.get("native_id") or
        norm(record["title"])!=norm(row["title"]) or all_routes[canonical]!={native} or
        title_keys[norm(row["title"])]!={native}):
        audit["source_identity_or_title_alias_held"]+=1
        continue
    if not (record.get("mode")=="deadline" and record.get("goal_rub",0)>0 and
            0<=record.get("pledged_rub",-1)<record["goal_rub"] and
            record.get("closing_text","").casefold() in {"проект завершен","проект завершён"} and
            any(terminal.fullmatch(x) for x in record.get("timer_text",[]))):
        audit["incomplete_original_completion_witness"]+=1
        continue
    if native in successful_ids:
        audit["conflicting_original_final_state"]+=1
        continue
    original={key:record[key] for key in ("native_id","title","canonical_url","capture_timestamp","warc_target",
       "filename","offset","length","index_row","index_receipt","collection","body_sha256","pledged_rub","goal_rub",
       "supporters","mode","outcome_evidence","timer_text","closing_text")}
    original["creditless_archived_original_ref"]=row["archive_url"]
    original["population_membership"]=past_ref
    original["platform"]="Boomstarter"
    novel[native]=original
with (root/"new-population.ndjson").open("w") as out:
    for r in novel.values():
        print(json.dumps(r,ensure_ascii=False),file=out)
result={"scope":"Boomstarter native campaigns in the approved 2010–2026 window. Fixed-deadline terminal below-goal status is disjoint from the successful baseline.",
        "previous_known_unique":before,"known_unique":before+len(novel),
        "adjustment":len(novel),"previous_overall_known_source":overall_ref,
        "platforms":{"Boomstarter":{"previous_minimum":previous_platform_floor,
           "new_minimum":previous_platform_floor+len(novel),"previous_source":past_ref,
           "new_launch_identity_ref":"new-population.ndjson","additional_named_launches":list(sorted(novel)),
           "known_named_baseline":len(failed|dict.fromkeys(past_additions)),"positive_evidence_rule":"Unique native ID and canonical route, exact archived author title, rendered terminal numeric total below original fixed goal, published close date and no conflicting successful snapshot.",
           "guards":{"credited_native_ids":len(credited),"archive_baseline_source_hashes":known_inputs}}},
        "withheld":dict(audit)}
(root/"population-update.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
print({k:v for k,v in result.items() if k not in ("platforms",)})
