"""Consolidate archive decisions, keeping previously classified or ambiguous identities out."""
from collections import Counter
import json
from pathlib import Path
import sys

out=Path(sys.argv[1])
manual=json.loads((out/"manual-cases.json").read_text())
folders=[out/name for name in ("jan2022","apr2019")]

def write(p, data):
    p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")

def load(p):
    return list(map(json.loads,p.open()))

def lines(p, rows):
    p.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))

accepted={}
holds={}
stats=Counter()
meta={}
by_year={}
for folder in folders:
    source=next(folder.glob("*.meta.json"))
    audit=json.loads((folder/"variant-source-audit.json").read_text())
    assert audit["population_delta"]==0 and not (folder/"variant-population-provenance.ndjson").stat().st_size
    meta[folder.name]={"snapshot":json.loads(source.read_text()),"population_delta":0,
                      "annual_known_intersection":audit["valid_distinct_by_year"],
                      "population_by_year_changes":audit["population_by_year"]}
    for filename in ("variant-input-holds.ndjson","creator-pitch-variant-holds.ndjson","kickstarter-variant-decisions.ndjson"):
        for r in load(folder/filename):
            native=str(r["native_id"])
            key=native,r.get("source_capture"),r.get("source_line"),r.get("source_row_in_line")
            if native in manual["saved_before"]:
                holds[key]=dict(r,status="withheld",reason="earlier_resolved_campaign")
                continue
            if native in manual["defer"]:
                holds[key]=dict(r,status="withheld",reason=manual["defer"][native])
                continue
            if native in manual["from_held"] or native in manual["replace"]:
                update=manual["from_held"].get(native) or manual["replace"][native]
                r.update(update,status="excluded_explicit_non_target_offer")
                r.pop("reason",None)
            if r.get("status")=="excluded_explicit_non_target_offer":
                accepted.setdefault(native,r)
                stats["candidate_"+folder.name]+=1
            else:
                holds[key]=r
already={str(r["native_id"]) for r in load(out/"kickstarter-compound-decisions.ndjson")}
lines(out/"kickstarter-archive-decisions.ndjson", (r for n,r in accepted.items() if n not in already))
lines(out/"creator-pitch-variant-holds.ndjson",(r for key,r in holds.items() if key[0] not in accepted and key[0] not in already))
quality=json.loads((out/"compound-qa.json").read_text())
write(out/"material-checks.json",{"manual":manual,"compound":quality,"archives_before_historical_guard":stats,
    "historical_primary_reference":"agent-work/research/crowdfunding/project-throughput/2026-12-22-112311-crowdfunding-original-offers/confirmed-kickstarter-regional-games-and-tools-2019-2024.json"})
write(out/"population-comparison.json",{"archives":meta,"adjustment":0,"basis":"No additional identified native launches after comparison with the saved yearly keys."})
