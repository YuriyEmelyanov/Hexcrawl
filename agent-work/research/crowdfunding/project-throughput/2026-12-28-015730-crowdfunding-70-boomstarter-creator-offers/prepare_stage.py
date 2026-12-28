"""Package scope, provenance and continuation for the Boomstarter archive follow-up."""
from collections import Counter
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

folder=Path(sys.argv[1])
directory,previous,started,recorded,next_count=sys.argv[2:7]
archive_prior="agent-work/research/crowdfunding/project-throughput/2026-12-28-003021-crowdfunding-70-boomstarter-archive-tail"
archive_link=archive_prior+"/native-archive-cursor.json"
source_root=Path("batch70/next50")
source_count=sum(1 for _ in (source_root/"boom-native-holds-full.ndjson").open())
def write(name,obj):
    (folder/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+"\n")
decisions=list(map(json.loads,(folder/"boomstarter-native-decisions.ndjson").open()))
for row in decisions:
    for label in ("canonical_url","archive_url"):
        u=urlsplit(row[label])
        assert u.scheme in {"http","https"} and not any((u.query,u.fragment,u.username,u.password)),row["native_id"]
    assert row["platform"]=="Boomstarter" and row.get("positive_launch_witness")
assert len({r["native_id"] for r in decisions})==len(decisions)
by_rule=Counter(r["rule"] for r in decisions)
write("inputs.json",{"checkpoint_before":previous,"inherited_exact_source_cursor":archive_link,
    "original_lookup":archive_prior+"/native_boomstarter.py","native_holds_ref":archive_link,
    "original_source_rows_in_local_replay":source_count,"screen":directory+"/creator_commitments.py",
    "adjudication":directory+"/confirm_shortlist.py","reconciliation":directory+"/reconcile_pending.py"})
write("material-checks.json",{"confirmed_new_regional_hex_signals":0,"new_known_launches":0,
    "final_rule_counts":by_rule,"checked_decision_count":len(decisions),"audit":directory+"/scope-audit.json"})
remaining=f"Next, use the prepared {next_count} public Kickstarter campaign description captures or other equivalent archived original sources."
write("method.json",{"method_audit":{"Boomstarter":"Reused original title/pitch and creator story. Requires corroborating funded product and production or delivery witness. Tabletop, ambiguous products, or mixed offers remain open."},
    "updates":{"boomstarter":{"next":"Resume the earlier native archive cursor for additional ambiguous or unavailable campaigns.",
                             "last_held_summary":archive_link},"kickstarter":{"next":remaining}}})
write("end-of-stage.json",{"status":"checkpoint_saved_target_pending","run_id":directory.split("/")[-1],
    "stage":"crowdfunding_70_boomstarter_archived_creator_offer_review","last_successful_step":"Native replay and named product re-adjudication.",
    "started_at":started,"recorded_at":recorded,"observed_error":None,"cause_status":"not_applicable",
    "stop_reason":"Completed reproducible pass over stocked creator story holds.","resume":remaining,
    "needs_owner_action":False,"saved_results":[directory+"/summary.json",directory+"/report.md"]})
message="Boomstarter. Переиспользованы оригинальные описания "+f"{source_count:,}".replace(",","\u202f")+" ранее отложенных кампаний. Проверка заявленного продукта и конкретной работы автора дала "+str(len(decisions))+" дополнительных решений. Состав известных запусков подтверждён в прежней контрольной точке. [Источники и критерии](inputs.json) · [Проверка](scope-audit.json)."
(folder/"story-report.txt").write_text(message+"\n")
