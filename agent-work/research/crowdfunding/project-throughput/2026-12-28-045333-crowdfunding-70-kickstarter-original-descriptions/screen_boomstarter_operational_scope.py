"""Review held Boomstarter campaigns for a specific corroborated nongaming workflow."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import random
import sys
from urllib.parse import urlsplit

from boomstarter_operational_scope import offer_rule
from reconcile import replay

def verdict(row):
    if match := offer_rule(row):
        group, proposition, restatement, use = match
        return dict(rule="boomstarter_documented_operational_scope_"+group,
                    evidence_terms=[proposition, restatement, use])
    return None

repo,target,previous=map(Path,sys.argv[1:4])
closed={native for platform,native in replay(repo,previous)[1] if platform=="Boomstarter"}
groups=defaultdict(dict)
source_hashes={}
for name in sys.argv[4:]:
    path=Path(name)
    with path.open("rb") as file:
        digest=sha256()
        for block in iter(lambda:file.read(1_048_576),b""):
            digest.update(block)
    source_hashes[name]=digest.hexdigest()
    for line in path.open():
        row=json.loads(line)
        if not (row.get("positive_launch_witness") and row.get("native_id") and row.get("archive_url")):
            continue
        if row["native_id"] in closed or row.get("reason")!="offer_still_insufficient":
            continue
        groups[row["native_id"]][row["archive_url"],row["source_sha256"]]=row

output=defaultdict(list)
failures=Counter()
manual_holds={}
author_crosschecks={
    24982:{"scope_explanation":"Вторая аудиокнига по отдельному циклу бесед о детстве и семье. Автор отличает её от первого профинансированного диска и называет монтаж трёх новых бесед, мастер-диск и тираж.",
           "verified_distinct_native_launch":9528},
    9528:{"scope_explanation":"Первый сбор на запись воспоминаний Ивана Краско о его жизни и ролях. Второй диск финансируется отдельным нативным запуском 24982.",
          "verified_distinct_native_launch":24982},
    137925:{"rule":"boomstarter_published_audio_catalog_application",
            "scope_explanation":"Сбор за приложение для каталога аудиокниг, лекций и авторских рассказов. Аудиозаписи подтверждают назначение сервиса."},
    2727:{"rule":"boomstarter_clothing_line_and_music_label",
          "scope_explanation":"Автор называет конкретные изделия одежды из хлопка и отдельный выпуск музыки на лейбле East UNITED Music."}
}

for native, observations in groups.items():
    if native in manual_holds:
        failures["manual_context_hold"] += 1
        continue
    record=list(observations.values())
    if len({urlsplit(r["canonical_url"]).path.rstrip("/") for r in record})!=1:
        failures["native_route_conflict"]+=1
        continue
    findings=[verdict(r) for r in record]
    if not all(findings) or len({v["rule"] for v in findings})!=1:
        failures["insufficient_or_mixed_scope"]+=1
        continue
    row=record[0]
    fields=("platform","native_id","canonical_url","archive_url","title","positive_launch_witness",
            "source_sha256","source_bytes_examined","outcome_evidence","public_state")
    proof={f:row[f] for f in fields if f in row}
    v={**findings[0],**author_crosschecks.get(native,{})}
    output[v["rule"]].append({**proof,**v,"status":"excluded_verified_original_funded_offer"})
(out:=target/"boomstarter-concrete-offer-decisions.ndjson").write_text(
    "".join(json.dumps(row,ensure_ascii=False)+"\n" for rows in output.values() for row in rows))
audit={"reusable_native_holds":len(groups),"source_hashes":source_hashes,
       "scoped_decisions_before_native_dedup":{k:len(v) for k,v in output.items()},
       "failures":dict(failures),"already_closed_native_ids_in_full_checkpoint":len(closed),
    "manual_source_crosschecks":author_crosschecks,"manual_holds":manual_holds,
       "previous_archive_source_refs":[
           "agent-work/research/crowdfunding/project-throughput/2026-12-28-000257-crowdfunding-70-boomstarter-archive-resume/native-archive-cursor.json",
           "agent-work/research/crowdfunding/project-throughput/2026-12-28-003021-crowdfunding-70-boomstarter-archive-tail/native-archive-cursor.json"],
       "samples":{k:random.Random(631).sample(v,min(18,len(v)))
                                     for k,v in output.items()}}
(target/"boomstarter-concrete-offer-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print({k:v for k,v in audit.items() if k != "samples"})
