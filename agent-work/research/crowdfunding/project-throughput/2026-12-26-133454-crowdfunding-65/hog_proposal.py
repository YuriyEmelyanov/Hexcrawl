"""Recompute the develop scenario and its overall ranking effect, for approval."""
import json, math, sys
from pathlib import Path
root=Path(sys.argv[1])
v6=root/"final-2026-12-26-v6"
gross=root/"final-2026-12-26-v6-gross"
modes=json.loads((gross/"inputs.json").read_text())["modes"]
def ranks(scores):
    ordered=sorted(scores,key=lambda g:(-scores[g],g))
    out={}
    a=0
    while a<len(ordered):
        k=a+1
        while k<len(ordered) and abs(scores[ordered[k]]-scores[ordered[a]])<1e-8: k+=1
        out.update(dict.fromkeys(ordered[a:k],(a+k+1)/2))
        a=k
    return out
def axis(mode, name):
    return {r["id"]:r["after_v6"] for r in map(json.loads,(v6/f"movements-{mode}-{name}.ndjson").read_text().split("\n")[:-1]) if r["after_v6"]["rank"] is not None}
out={}
for mode,coef in modes.items():
    baseline=json.loads((gross/f"ranking-{mode}.json").read_text())["mausritter_correction"]
    fill=axis(mode,"develop")
    create=axis(mode,"create")
    ready={x["id"]:x for x in baseline["ready"]}
    old=fill["MAUS"]
    b=438*coef["K"]*coef["G"]
    p=old["p"]+(1-old["p"])*(-math.expm1(-coef["w"]*b/old["M"]))
    d=old["M"]*p*old["T"]
    u=d*old["R"]*old["C"]
    new={**old,"p":p,"D":d,"U":u}
    fill_scores={g:r["U"] for g,r in fill.items()}
    new_scores={**fill_scores,"MAUS":u}
    next_fill=ranks(new_scores)
    shared={x["id"] for x in baseline["overall"]}
    def overall(dv):
        by_axis=[ranks({g:source[g] for g in shared}) for source in ({g:r["U"] for g,r in create.items()},dv,{g:r["U"] for g,r in ready.items()})]
        return ranks({g:-sum(r[g] for r in by_axis)/3 for g in shared})
    previous=overall(fill_scores)
    assert previous["MAUS"]==baseline["mausritter"]["overall"]
    nxt=overall(new_scores)
    out[mode]={"N_gross":438,"B":b,"coefficients":coef,"before":old,"candidate":{**new,"rank":next_fill["MAUS"],"overall":nxt["MAUS"]},"prior_overall":previous["MAUS"],"develop_movements":[[g,fill[g]["rank"],k] for g,k in sorted(next_fill.items(),key=lambda z:z[1]) if k!=fill[g]["rank"]],"overall_movements":[[g,previous[g],k] for g,k in sorted(nxt.items(),key=lambda z:z[1]) if k!=previous[g]]}
print(json.dumps(out,indent=2))
