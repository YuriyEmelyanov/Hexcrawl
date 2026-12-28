"""Pack reproducible original-offer decisions and a precise continuation."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import random
import sys

from screen_primary_use import OUTCOMES, write_records

folder=Path(sys.argv[1])
cfg=json.loads((folder/"stage-config.json").read_text())
dest=cfg["directory"]
started=cfg["started"]
recorded=sys.argv[2]
audit=json.loads((folder/"stocked-source-audit.json").read_text())
replay=json.loads((folder/"replay-audit.json").read_text())
checkpoint=cfg["previous"]
source_notes={
    "Ulule":"Retained original platform description and funding-use fields. Source rows retain the native record, archived offset and exact first-party response hash.",
    "Boomstarter":"Retained original creator page. All newly credited verdicts have exact native ID plus canonical campaign-route membership in the released named known-launch rollup."
}

def read_rows(name):
    with (folder/name).open() as file:
        return list(map(json.loads,file))

def put(name,value):
    (folder/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n")

all_decisions=[]
samples=defaultdict(list)
previously_counted=[]
for platform,name in OUTCOMES.items():
    kept=read_rows(name)
    assert len(kept)==replay[name]["accepted"]
    all_decisions.extend(kept)
    previously_counted.extend({"platform":platform,**row} for row in replay[name]["duplicate_matches"])
    for row in kept:
        assert row["platform"]==platform and row["matched_terms"] and row.get("canonical_url")
        samples[(platform,row["rule"])].append(row)
assert len({(r["platform"],r["native_id"]) for r in all_decisions})==len(all_decisions)
held=read_rows("preserved-primary-pending.ndjson")
credit_keys={(r["platform"],r["native_id"]) for r in all_decisions}
assert not any((r["platform"],r["native_id"]) in credit_keys for r in held)
cursor_refs=[]
for start in range(0,len(held),2600):
    file=f"retained-pending-{start:05d}.ndjson.gz"
    text="".join(json.dumps(r,ensure_ascii=False)+"\n" for r in held[start:start+2600])
    (folder/file).write_bytes(gzip.compress(text.encode(),mtime=0))
    cursor_refs.append(dest+"/"+file)

put("inputs.json",{"prior_checkpoint":checkpoint,"method":dest+"/screen_primary_use.py",
    "source_cohorts":{p:{**entry,"provenance":source_notes[p]} for p,entry in audit.items()},
    "unresolved":cursor_refs,"exact_duplicates_held":previously_counted})
put("quality-checks.json",{"decision_count":len(all_decisions),"same_id_or_alias_discarded":len(previously_counted),
    "source_gates":["native ID and canonical campaign route","dated or independently witnessed public launch",
        "explicit funded object in the original author text","operational evidence and two distinct concrete specifications",
        "mixed or regional tabletop offers held for primary-product review"],
    "quality_sample_by_platform_and_rule":{" / ".join(k):random.Random(72).sample(v,min(6,len(v))) for k,v in sorted(samples.items())}})
by_platform_holds=Counter(r["platform"] for r in held)
by_platform_decisions=Counter(r["platform"] for r in all_decisions)
put("retained-source-cursor.json",{"previous_kickstarter_cursor":checkpoint.rsplit("/",1)[0]+"/archive-cursor.json",
    "next_kickstarter_original_capture_inventory":checkpoint.rsplit("/",1)[0]+"/next-source-comparison.json",
    "held":dict(by_platform_holds),"remaining_by_platform_and_reason":{p:dict(Counter(r["reason"] for r in held if r["platform"]==p)) for p in audit},
    "pending_decisions_refs":cursor_refs,
    "status":"Retained files scanned by creator-purpose rules. Continue only on additional or materially distinct evidence."})
put("method.json",{"method_audit":{p:source_notes[p] for p in audit},
    "updates":{p.lower():{"creator_purpose_batch":dest+"/retained-source-cursor.json",
        "remaining_retained_text_candidates":by_platform_holds[p]} for p in audit}})
put("material-checks.json",{"confirmed_new_hexcrawl_signals":0,"confirmed_new_scope_verdicts":dict(by_platform_decisions),
    "related_scope_still_open":sum(r.get("regional_text_review_needed",False) for r in held),
    "scope":"All saved decisions record a specific campaign outside the regional hexcrawl research. Unresolved tabletop and mixed format remain held."})
put("end-of-stage.json",{"status":"checkpoint_partial_target_remaining","run_id":cfg["id"],"stage":"original_creator_funding_purpose",
    "started":started,"recorded":recorded,"last_successful_step":"Native and route replay verified both preserved creator cohorts.",
    "needs_owner_action":False,"continuation_ref":dest+"/retained-source-cursor.json"})
fr=by_platform_decisions["Ulule"]
ru=by_platform_decisions["Boomstarter"]
(folder/"story-report.txt").write_text(
    f"В этой партии решения по тексту авторов сохранены для {fr} кампаний Ulule и {ru} Boomstarter. "
    "Для Boomstarter дополнительно проверено точное вхождение в опубликованный поимённый список известных запусков. "
    "Пограничные карточки сохранены отдельно с причиной. "
    "[Источники и критерии](inputs.json) · [Проверка решений](quality-checks.json) · [Курсор](retained-source-cursor.json).\n")
