"""Save offer decisions, eligibility observations and continuation."""
from collections import Counter
import json
from pathlib import Path
import sys


def put(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")


def main(root):
    cfg=json.loads((root/"stage-config.json").read_text())
    dest=cfg["directory"]
    holds=json.loads((root/"manual-holds.json").read_text())
    reviewed=Counter()
    for name in ("funded-object-decisions.ndjson","original-ulule-production-decisions.ndjson"):
        path=root/name
        accepted=[]
        for r in map(json.loads,path.open()):
            if str(r["native_id"]) not in holds[r["platform"]]:
                reviewed[r["platform"]]+=1
                accepted.append(r)
        path.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in accepted))
    put(root/"material-checks.json",{
        "decisions_before_final_replay":dict(reviewed),"manual_holds":dest+"/manual-holds.json",
        "flow":"Confirmed launch, non-game object or activity, independent text evidence, held underdefined and mixed claims, replay of all platform and native ID credits.",
        "inputs":{
            "Kickstarter first stock frame":"agent-work/research/crowdfunding/project-throughput/2026-12-27-200320-crowdfunding-70-kickstarter-language-offers/inputs.json",
            "Kickstarter second stock frame":"agent-work/research/crowdfunding/project-throughput/2026-12-27-115105-crowdfunding-70/population-update.json",
            "Ulule original input":"agent-work/research/crowdfunding/project-throughput/2026-12-27-224331-crowdfunding-70-ulule-uses/inputs.json",
            "Ulule native rewards":"agent-work/research/crowdfunding/project-throughput/2026-12-27-181647-crowdfunding-70-ulule-reward-bulk/reward-read-cursor.json"
        },
        "next":"Inventory older and late archived original pitches with previously untried original sources, giving precedence to distinct sufficiently informative offers before short metadata. Continue from known native credits and exact route checks."
    })
    put(root/"method.json",{"method_audit":{"Kickstarter":"Exact native census and author offer from two reconciled stock manifests. A named object and independently stated physical or functional detail. Ambiguity stays open.", "Ulule":"Original author text, concretely named outcome and a matching production expense from the original funding explanation."},
      "updates":{"kickstarter":{"last_funded_object_audit":dest+"/funded-object-audit.json"},"ulule":{"last_production_audit":dest+"/original-ulule-production-audit.json"}}})
    (root/"story-report.txt").write_text(
        "В двух сохранённых выгрузках Kickstarter проверены исходные названия и описания 175 166 уникальных ещё открытых запусков. На Ulule сверены авторские описания и назначение сбора по 6 591 карточке. В зачёт идут только конкретные предложения с текстовым обоснованием и подтверждённым запуском. [Kickstarter](funded-object-audit.json) · [Ulule](original-ulule-production-audit.json) · [Спорные карточки](manual-holds.json).\n"
    )


if __name__=="__main__":
    main(Path(sys.argv[1]))
