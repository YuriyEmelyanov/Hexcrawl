"""Promote archive rows to the existing successful-campaign cohort only on exact evidence."""
import json
from collections import Counter, defaultdict
from pathlib import Path
import re
from native_archive import route

root=Path(__file__).parent
before=Path("batch108")
pending={r["native_id"]:r for r in map(json.loads,(root/"success-input.ndjson").open())}
originals=list(map(json.loads,(root/"success-originals.ndjson").open()))
prior=set()
for b, name in [(77,"credit-ids.json")]+[(b,"credited-ids.json") for b in (77,79,80,81,82,83,88,93,99,102,108)]:
    prior.update(json.load(open(f"batch{b}/{name}")))
assert len(prior)==7967
previous_open=set(json.loads((before/"next-native-ids.json").read_text()))
success_source="agent-work/research/crowdfunding/project-throughput/2026-12-27-005108-crowdfunding-65/population-update.json"
floor_day="20250924"
eligible=defaultdict(list)
failures=Counter()
def norm(t):
    return " ".join(re.findall(r"\w+",t.casefold().replace("ё","е")))
for capture in originals:
    ident=capture["expected_native_id"]
    past=pending[ident]
    assert ident not in prior|previous_open
    if capture.get("native_id")!=ident or capture.get("status")!="ready_to_review":
        failures[capture.get("status",capture["transport"])]+=1
        continue
    if route(capture["canonical_url"])!=route(past["canonical_url"]) or norm(capture["title"])!=norm(past["title"]):
        failures["title_or_route_difference"]+=1
        continue
    if capture["capture_timestamp"][:8]>floor_day:
        failures["capture_later_than_dated_pass_floor"]+=1
        continue
    if capture.get("outcome_evidence")!="successful":
        failures["explicit_success_not_available"]+=1
        continue
    eligible[ident].append(capture)

restored={}
for ident,rows in eligible.items():
    past=pending[ident]
    best=max(rows,key=lambda x:(x.get("story_chars",0),x["capture_timestamp"]))
    restored[ident]=dict(past,
        cohort="successful_in_dated_platform_total",current_hold="creator_short_text_insufficient_or_conflicting",
        creator_frames=[{"title":best["title"],"pitch":best["pitch"]}],
        population_url=past["archive_url"],population_source=success_source,
        population_outcome="successful_before_or_on_2025_09_24",
        population_launch_proof="Explicit final successful state in archived native record dated no later than 2025-09-24")
with (root/"successful-native-join.ndjson").open("w") as out:
    for ident,row in sorted(restored.items()):
        print(json.dumps(row,ensure_ascii=False),file=out)
info={"archive_requests":len(originals),"distinct_final_success_before_floor_date":len(restored),
      "not_proven_from_current_capture":dict(failures),"successful_source":success_source,
      "new_denominator_entries":0}
(root/"successful-join-audit.json").write_text(json.dumps(info,ensure_ascii=False,indent=2)+"\n")
print(info)
