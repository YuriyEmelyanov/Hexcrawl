"""Find repeated credited Kickstarter IDs between preserved stages after v7."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import gzip
import json

cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument("archive",type=Path)
cli.add_argument("out",type=Path)
args=cli.parse_args()
root=args.archive
doc=json.loads((root/"post-v7-repeat-manifest.json").read_text())
def rows(ref):
    path=root/ref.replace("/","__")
    body=gzip.open(path,"rt").read() if ref.endswith(".gz") else path.read_text()
    return [json.loads(l) for l in body.splitlines() if l.strip()] if ".ndjson" in ref else json.loads(body)
covered=set()
for ref in doc["already_published_corrections"]:
    for r in rows(ref):
        if r["platform"]=="Kickstarter":
            covered.add((r["duplicate_ref"],r["duplicate_row"]))
for line in (root/"post-v7-repeat-rows.ndjson").read_text().splitlines():
    r=json.loads(line)
    covered.add((r["repeat"]["path"],r["repeat"]["row"]))
observed=defaultdict(list)
reviewed=0
for stage in doc["post_v7_stages"]:
    stage_rows=0
    for ref in stage["decision_refs"]:
        for pos,r in enumerate(rows(ref),1):
            stage_rows+=1
            if (ref,pos) in covered or not r.get("launch_utc"):
                continue
            assert r["platform"]=="Kickstarter"
            dt=datetime.fromisoformat(r["launch_utc"])
            if dt.tzinfo:
                dt=dt.astimezone(timezone.utc)
            observed[(int(r["native_id"]),dt.date().isoformat())].append(
                dict(ref=ref,line=pos,title=r.get("title"),canonical_url=r.get("canonical_url"),
                     checkpoint=stage["summary_ref"]))
    assert stage_rows==stage["reported_kickstarter_increment"]
    reviewed+=stage_rows
repeats=[dict(native_id=k[0],launch_day_utc=k[1],rows=v) for k,v in sorted(observed.items())
         if len(v)>1]
(args.out/"repeat-leads.json").write_text(json.dumps(repeats,ensure_ascii=False,separators=(",",":"))+"\n")
summary={"stages":len(doc["post_v7_stages"]),"reviewed_decision_rows":reviewed,
         "already_handled_rows_in_this_manifest":reviewed-sum(map(len,observed.values())),
         "rows_from_published_corrections_total":len(covered),
         "same_native_id_and_day_groups":len(repeats),"possible_repeated_rows":sum(len(r["rows"])-1 for r in repeats),
         "repeats_by_later_stage":dict(Counter(x["checkpoint"] for r in repeats for x in r["rows"][1:]))}
(args.out/"repeat-audit.json").write_text(json.dumps(summary,ensure_ascii=False,separators=(",",":"))+"\n")
print(summary)
