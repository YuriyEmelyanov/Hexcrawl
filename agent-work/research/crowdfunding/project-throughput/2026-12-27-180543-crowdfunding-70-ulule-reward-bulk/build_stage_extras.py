"""Publish the compact reward scan and preserve the continuing position with the checkpoint."""
from collections import Counter
import json
from pathlib import Path
import sys

d=Path(sys.argv[1])
stage=sys.argv[2]
previous=sys.argv[3]
cursor=json.loads((d/"reward-read-cursor.json").read_text())
ledger=list(map(json.loads,(d/"ulule-structured-reward-decisions.ndjson").open()))
by_rule=Counter(r["rule"] for r in ledger)
by_year=Counter(r["launch_utc"][:4] for r in ledger)

def write(p,x):
    p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+"\n")

if sys.argv[4]=="before":
    prior=json.loads((Path("batch70/repo")/previous).read_text())
    source_queue=prior["next"]["Ulule"]["reward_queue_ref"]
    method={"method_audit":{"Ulule":"Match public reward descriptions to explicit main offer and independent creator description, enforcing original ID, canonical route, UTC launch date and positive reward facts. The prior reviewed native and verified route ledgers are replayed before saving."},
            "updates":{"Ulule":{"next":"Continue the frozen original Ulule rewards queue from next_reward_position, filtering historical verdicts before scoring. Relevant text mixed with games remains on primary verification.",
                       "next_reward_position":cursor["next_position"],"reward_queue_size":cursor["queue_size"],
                       "last_reward_audit_ref":stage+"/reward-read-cursor.json",
                       "reward_queue_ref":stage+"/reward-read-cursor.json" if cursor["queue_parts"] else source_queue}}}
    write(d/"method.json",method)
else:
    pub=json.loads((d/"publication.json").read_text())
    summary=json.loads((d/"summary.json").read_text())
    expanded=[stage+"/"+part["file"] for part in cursor["queue_parts"]+cursor["read_parts"]]
    summary["method_audit"].update(decision_details=stage+"/ulule-decisions-by-format.json",
             hold_refs=[stage+"/reward-read-cursor.json",*[x for x in expanded if "reward-read" in x]])
    pub["publish"].extend(expanded)
    write(d/"summary.json",summary)
    write(d/"publication.json",pub)
    write(d/"ulule-decisions-by-format.json",{"by_rule":by_rule,"by_launch_year_utc":by_year,"total":len(ledger)})
    n=cursor["attempted_positions_this_batch"]
    found=cursor["observed_http_counts"].get("200",0)
    note=f"Из очереди Ulule в {cursor['queue_size']:,} известных запусков сверено {n:,} позиций. В зачёт вошли {len(ledger):,} новых решений по авторскому описанию, назначению денег и вознаграждениям. Карточки без достаточных свидетельств сохранены по ID. Следующая позиция очереди — {cursor['next_position']}. [Курсор и проверка](reward-read-cursor.json) · [Решения по годам и формату](ulule-decisions-by-format.json).".replace(",", " ")
    # Keep authored paragraphs separate from generated counts.
    extended=(d/"case-report.txt").read_text().strip() if (d/"case-report.txt").exists() else ""
    (d/"story-report.txt").write_text(note+"\n\n"+extended+"\n")
