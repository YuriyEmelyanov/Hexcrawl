"""Preserve checked decisions after manually holding four mixed or underspecified uses."""
from collections import Counter
import json
from pathlib import Path
import sys

target=Path(sys.argv[1])
holds={
    81359:"Тематический вечер по Dragon Age. Первичное предложение требует проверки полного состава программы и возможной отдельной игровой активности.",
    56613:"Указание на оплату услуг само по себе не подтверждает функциональность приложения. Требуется независимое основание.",
    11563:"Онлайн-марафон с несколькими форматами. Не подтверждён состав программы и отдельные предложения.",
    125533:"Описана поездка на фестиваль. Найденная строка о декорациях не связывает расход с этой кампанией напрямую.",
}
rules=Counter()
qualified={}
with (target/"boomstarter-native-decisions.ndjson").open("w") as out:
    for row in map(json.loads,(target/"candidate-decisions.ndjson").open()):
        native=row["native_id"]
        if native in holds:
            qualified[native]={**row,"reason":holds[native]}
            continue
        count=rules[row["rule"]]
        rules[row["rule"]]=count+1
        print(json.dumps(row,ensure_ascii=False),file=out)
(target/"scope-audit.json").write_text(json.dumps({"rules_before_replay":rules,
    "manual_holds":qualified,"proof_source":"Previously recovered public creator campaign metadata and original Boomstarter story.",
    "decision_constraint":"Exact visible offer in original title or pitch; creator story independently states a matching product and specified work.",
    "denominator":"Same public launches already checked for new population in the previous archive stage. No additional discovery."},
    ensure_ascii=False,indent=2)+"\n")
