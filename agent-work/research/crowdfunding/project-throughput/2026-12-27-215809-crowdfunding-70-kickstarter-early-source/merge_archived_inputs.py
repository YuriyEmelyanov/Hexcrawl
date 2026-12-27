"""Combine independently recovered Kickstarter pitches without repeating a native launch."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import sys
import re
from urllib.parse import urlsplit
from assemble_archive import normalize, path_for

def combine(root, sources):
    rows = defaultdict(list)
    population = defaultdict(list)
    conflicts=[]
    dates=set()
    for source in sources:
        dates.add(source.name)
        for row in map(json.loads,(source/"variant-screen-input.ndjson").open()):
            rows[row["native_id"]].append(row)
        for row in map(json.loads,(source/"variant-population-provenance.ndjson").open()):
            population[row["native_id"]].append(row)
    result=[]
    status=Counter()
    for native,snapshots in rows.items():
        by_identity={(path_for(row["canonical_url"]),row["launch_utc"]) for row in snapshots}
        if len(by_identity)!=1:
            conflicts.append({"native_id":native,"reason":"archive route or launch UTC conflict",
                              "sources":[r["source_url"] for r in snapshots]})
            continue
        row=max(snapshots,key=lambda x:(len(x["pitch"]), x["source_capture"])).copy()
        primary=normalize(row["pitch"])
        row["alternate_offer_texts"]=sorted({text for alt in snapshots for text in [alt["pitch"], *alt["alternate_offer_texts"]]
                                             if normalize(text)!=primary}|{alt["title"]+" "+alt["pitch"] for alt in snapshots
                                             if normalize(alt["title"])!=normalize(row["title"])})
        row["archive_provenance"]=[{k:alt[k] for k in ("source_capture","source_url","source_line","source_row_in_line")} for alt in snapshots]
        if native in population:
            conflicts.append({"native_id":native,"reason":"native ID pending exact independent population census join",
                              "sources":[r["source_url"] for r in snapshots]})
            continue
        status["decision_ready_original_identity"]+=1
        status["multiple_snapshots"]+=len(snapshots)>1
        if row["alternate_offer_texts"]:
            status["with_alternate_pitch"]+=1
        result.append(row)
    for name,output in [("variant-screen-input",result),("archive-cross-source-holds",conflicts),
                        ("population-identity-holds",[r[0] for _,r in sorted(population.items())])]:
        (root/(name+".ndjson")).write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in output))
    audit={**status,"sources":sorted(dates),"unique_population_held":len(population),
           "distinct_origin_campaigns":len(rows),"cross_source_holds":len(conflicts)}
    (root/"cross-source-audit.json").write_text(json.dumps(audit,indent=2)+"\n")
    print(json.dumps(audit))

if __name__=="__main__":
    combine(Path(sys.argv[1]),[Path(p) for p in sys.argv[2:]])
