"""Promote archive rows to the existing successful-campaign cohort only on exact evidence."""
import gzip
import json
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
import re
from native_archive import route

root=Path(__file__).parent
before=Path("batch117")
pending={r["native_id"]:r for r in map(json.loads,(root/"success-input.ndjson").open())}
current=list(map(json.loads,(root/"success-originals.ndjson").open()))
prior_captures=[r for b in (110,111,113,115,116,117) for r in map(json.loads,Path(f"batch{b}/success-originals.ndjson").open()) if r["expected_native_id"] in pending]
prior=set()
for b, name in [(77,"credit-ids.json")]+[(b,"credited-ids.json") for b in (77,79,80,81,82,83,88,93,99,102,108,110,111,113,115,116,117)]:
    prior.update(json.load(open(f"batch{b}/{name}")))
assert len(prior)==8833
previous_open=set(json.loads((before/"next-native-ids.json").read_text()))
success_source="agent-work/research/crowdfunding/project-throughput/2026-12-27-005108-crowdfunding-65/population-update.json"
floor_day="20250924"
mode_source="https://te-st.org/reports/meetup-perm-crowdfunding-report/"
months=dict(zip("января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(),range(1,13)))
closed_date=re.compile(r"Заверш[её]н[ао]?\s+(\d{1,2})\s+([а-яё]+)\s+(20\d{2})",re.I)
def qualified(capture):
    if capture.get("outcome_evidence")=="successful":
        return "explicit_final_success"
    if capture.get("outcome_evidence")!="unknown":
        return None
    goal=capture.get("goal_rub") or 0
    pledged=capture.get("pledged_rub")
    if (capture.get("mode")!="deadline" or not 0<goal or pledged is None or pledged<goal
        or (capture.get("supporters") or 0)<=0 or (capture.get("closing_text") or "").casefold() not in ("проект завершен","проект завершён")):
        return None
    displayed=[]
    for label in capture.get("timer_text",[]):
        m=closed_date.fullmatch(label)
        if m and m[2].casefold() in months:
            try:
                displayed.append(date(int(m[3]),months[m[2].casefold()],int(m[1])))
            except ValueError:
                return None
    if len(set(displayed))!=1 or not date(2010,1,1)<=displayed[0]<=date.fromisoformat(capture["capture_timestamp"][:8]):
        return None
    return "completed_fixed_goal_at_or_above_target"
eligible=defaultdict(list)
failures=Counter()
def norm(t):
    return " ".join(re.findall(r"\w+",t.casefold().replace("ё","е")))
conflict_ids={r["expected_native_id"] for r in current+prior_captures
              if r.get("native_id")==r["expected_native_id"]
              and r.get("outcome_evidence") in ("closed_fixed_goal_below_target","failed_explicit_final_state")}
sources={}
for capture in current+prior_captures:
    ident=capture["expected_native_id"]
    past=pending[ident]
    if ident in prior or ident in previous_open or ident in conflict_ids:
        continue
    if capture.get("native_id")!=ident or capture.get("status")!="ready_to_review":
        failures[capture.get("status",capture["transport"])]+=1
        continue
    if route(capture["canonical_url"])!=route(past["canonical_url"]) or norm(capture["title"])!=norm(past["title"]):
        failures["title_or_route_difference"]+=1
        continue
    if capture["capture_timestamp"][:8]>floor_day:
        failures["capture_later_than_dated_pass_floor"]+=1
        continue
    witness=qualified(capture)
    if not witness:
        failures["positive_completed_goal_not_available"]+=1
        continue
    eligible[ident].append((witness,capture))

# Protect the historical successful aggregate from saturation. Older credited
# members not in the exact failed cohort are conservatively reserved here.
failed=set()
for ledger in Path("batch77/source").glob("*disjoint-below-goal-launches-*.ndjson.gz"):
    with gzip.open(ledger, "rt") as source:
        failed.update(row["native_id"] for row in map(json.loads, source))
past_success=set()
for stage in (110,111,113,115,116,117):
    for name in ("new-population.ndjson","successful-native-join.ndjson"):
        with Path(f"batch{stage}",name).open() as source:
            target=failed if name.startswith("new-") else past_success
            target.update(row["native_id"] for row in map(json.loads, source))
room=2752-len((prior-failed)|past_success)
assert room>=0
def success_merit(ident):
    return not any(witness=="explicit_final_success" for witness,_ in eligible[ident]), ident
ordered=sorted(eligible,key=success_merit)
with (root/"success-cap-holds.json").open("w") as out:
    json.dump({"reserved_members":2752-room,"capacity":room,"withheld_candidates":[
        {"native_id":ident,"sources":[{k:row[k] for k in ("url","capture_timestamp","filename","offset","length","body_sha256")}
                                        for _,row in eligible[ident]]}
        for ident in ordered[room:]]},out,indent=2)
    print(file=out)
restored={}
for ident in ordered[:room]:
    rows=eligible[ident]
    past=pending[ident]
    witness,best=max(rows,key=lambda r:(r[0]=="explicit_final_success",r[1].get("story_chars",0),r[1]["capture_timestamp"]))
    sources[ident]=(witness,best)
    restored[ident]=dict(past,
        cohort="successful_in_dated_platform_total",current_hold="creator_short_text_insufficient_or_conflicting",
        creator_frames=[{"title":best["title"],"pitch":best["pitch"]}],
        population_url=past["archive_url"],population_source=success_source,
        population_outcome="successful_before_or_on_2025_09_24",
        population_launch_proof=(
            "Explicit final successful state in archived native record dated no later than 2025-09-24"
            if witness=="explicit_final_success" else
            f"Native fixed-deadline campaign completed on a recorded date; {best['pledged_rub']} RUB reached the {best['goal_rub']} RUB target. Platform account of its all-or-nothing fixed-duration rule: {mode_source}"),
        provenance_success_rule=witness)
with (root/"successful-native-join.ndjson").open("w") as out:
    for ident,row in sorted(restored.items()):
        print(json.dumps(row,ensure_ascii=False),file=out)
with (root/"successful-proof-captures.ndjson").open("w") as out:
    for ident,(witness,capture) in sorted(sources.items()):
        print(json.dumps(dict(capture,proof_of_success=witness),ensure_ascii=False),file=out)
info={"archive_requests":len(current),"prior_receipts_replayed":len(prior_captures),
      "distinct_final_success_before_floor_date":len(restored),
      "by_success_proof":dict(Counter(witness for witness,_ in sources.values())),
      "not_proven_from_current_capture":dict(failures),"successful_source":success_source,
      "successful_candidates_held_to_protect_existing_aggregate":len(ordered[room:]),"new_denominator_entries":0}
(root/"successful-join-audit.json").write_text(json.dumps(info,ensure_ascii=False,indent=2)+"\n")
print(info)
