"""Recompute the four research rankings from the v6 frozen base and evidence admitted at 65%."""
import copy
import csv
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

root, output = map(Path, sys.argv[1:3])
gross = root / "final-2026-12-26-v6-gross"
old = root / "final-2026-12-26-v6"

def get(file):
    return json.loads(file.read_text())

def save(name, value):
    (output / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")

evidence = get(output / "evidence.json")
src = get(gross / "inputs.json")
src["core_signals"].extend(evidence["core_additions"])
src["formats"].extend(evidence["ready_formats"])
counted = [c["key"] for s in src["core_signals"] for c in s["campaigns"]]
counted += [c["key"] for f in src["formats"] for c in f.get("campaigns",[f])]
assert len(counted) == len(set(counted))
assert evidence["develop"]["key"] not in counted
with tempfile.TemporaryDirectory() as tmp:
    inputs = Path(tmp) / "ready-inputs.json"
    inputs.write_text(json.dumps(src))
    ranked = json.loads(subprocess.check_output(["node", str(gross / "recalculate.mjs"), str(old), str(inputs)], text=True))

axes = ("create","develop","play_now")
def previous(mode, axis):
    return {r["id"]:{"title":r["title"], **r["after_v6"]}
            for r in map(json.loads,(old / f"movements-{mode}-{axis}.ndjson").read_text().splitlines())
            if r["after_v6"]["rank"] is not None}

def rank(rows, field):
    order = sorted(rows,key=lambda g:(-rows[g][field],g))
    a=0
    while a<len(order):
        b=a+1
        while b<len(order) and abs(rows[order[b]][field]-rows[order[a]][field])<1e-8:
            b+=1
        for n in range(a,b):
            g=order[n]
            rows[g].update(id=g,position=n+1,rank=(a+b+1)/2)
        a=b
    return [rows[g] for g in order]

def move(old_rows,new_rows,axis,why):
    report=[]
    for row in new_rows:
        g=row["id"]
        prior=old_rows.get(g,{})
        old_score=prior.get("mean_axis_rank" if axis=="overall" else "U")
        new_score=row.get("mean_axis_rank" if axis=="overall" else "U")
        if prior.get("rank")!=row["rank"] or old_score!=new_score:
            report.append({"id":g,"title":row["title"],"before":prior.get("rank"),"after":row["rank"],
                           "score_before":old_score,"score_after":new_score,
                           "reason":why.get(g,"Relative displacement after qualifying changes to other entries."),
                           "entered_top20":row["position"]<=20 and (prior.get("position") or 999)>20,
                           "left_top20":row["position"]>20 and (prior.get("position") or 999)<=20})
    return report

tables={}
full={}
movements={}
why_ready = {f["id"]:"Separate released ready-play format using the inherited conversion. "+f.get("reason",str(f["n"])+" gross campaign sponsorships.") for f in src["formats"]}
why_ready.update(MAUS="1191 gross sponsorships across Rolling Coast and Baron’s Grip.",SD="208 gross sponsorships from released Tower of Rime Light.",OSE="199 gross sponsorships from released Troll Hunter.")
for variant in ranked["variants"]:
    mode=variant["label"]
    pack=variant["unified_proposal"]
    baseline={a:previous(mode,a) for a in (*axes,"overall")}
    rows = {a:copy.deepcopy(baseline[a]) for a in ("create","develop")}
    rows["play_now"]={r["id"]:r for r in pack["ready"]}
    coef=src["modes"][mode]
    hog=evidence["develop"]
    fill=rows["develop"][hog["id"]]
    b=hog["n"]*coef["K"]*coef["G"]
    p=fill["p"]+(1-fill["p"])*(-math.expm1(-coef["w"]*b/fill["M"]))
    d=fill["M"]*p*fill["T"]
    fill.update(p=p,D=d,U=d*fill["R"]*fill["C"],N=hog["n"],B=b)
    shared=set(baseline["overall"])
    local=[{r["id"]:r["rank"] for r in rank({g:rows[a][g].copy() for g in shared},"U")} for a in axes]
    overall={}
    for g in shared:
        by_axis={a:axis[g] for a,axis in zip(axes,local)}
        mean=sum(by_axis.values())/len(axes)
        overall[g]={"title":baseline["overall"][g]["title"],"mean_axis_rank":mean,"negative_mean":-mean,"scenario_ranks":by_axis}
    result={a:rank(rows[a],"U") for a in axes}
    result["overall"]=rank(overall,"negative_mean")
    for item in result["play_now"]:
        if item["id"]=="LITM_BTW":
            item["title"]="Beyond the Woods ★ (Legend in the Mist supplement)"
    assert all(len(rr)>=20 for rr in result.values())
    assert len({r["id"] for r in result["play_now"]})==len(result["play_now"])
    why_hog={"MAUS":"438 campaign sponsorships enter the develop scenario via Hell in a Hog Waller."}
    reasons={"create":{},"develop":why_hog,"play_now":why_ready,
             "overall":{**why_ready,"MAUS":"Ready-play evidence (1191) and develop evidence (438), entering separate axes before aggregation."}}
    movements[mode]={a:move(baseline[a],rr,a,reasons[a]) for a,rr in result.items()}
    for a in axes:
        for record in movements[mode][a]:
            assert record["before"] is not None or a=="play_now"
    tables[mode]={a:rr[:20] for a,rr in result.items()}
    full[mode]=result
save("rankings.json",{"status":"awaiting_owner_approval","coverage_ref":evidence["coverage_ref"],"top20":tables,"full":full})
save("movements.json",movements)
with (output/"movements.csv").open("w",encoding="utf-8",newline="") as out:
    columns=["calibration","scenario","id","title","before","after","score_before","score_after","reason","entered_top20","left_top20"]
    writer=csv.DictWriter(out,columns)
    writer.writeheader()
    for mode,scenarios in movements.items():
        for axis,changes in scenarios.items():
            writer.writerows({"calibration":mode,"scenario":axis,**change} for change in changes)
