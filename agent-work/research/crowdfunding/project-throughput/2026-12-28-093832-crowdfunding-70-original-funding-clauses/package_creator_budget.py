"""Publish original scope decisions and compact, reproducible archive-prefix probes."""
from collections import Counter
import json
from pathlib import Path
import sys


def put(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")


def main(root):
    cfg=json.loads((root/"stage-config.json").read_text())
    target=cfg["directory"]
    holds=json.loads((root/"manual-budget-holds.json").read_text())
    for name in ("original-creator-budget-decisions.ndjson","original-boomstarter-creator-decisions.ndjson"):
        p=root/name
        rows=[r for r in map(json.loads,p.open()) if str(r["native_id"]) not in holds[r["platform"]]]
        p.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
    inspect=json.loads((root/"regional-context.json").read_text())
    all_rows=[]
    corpus=Path("batch70/next69/retained-creator-unreviewed.ndjson")
    want=("platform","native_id","title","launch_utc","canonical_url","archive_url","source_sha256",
          "prior_source_checkpoint","retained_local_row")
    for row in map(json.loads,corpus.open()):
        native=str(row["native_id"])
        if native in inspect:
            all_rows.append({**{k:row.get(k) for k in want},**inspect[native],"rule":"direct_primary_campaign_scope"})
    assert {str(r["native_id"]) for r in all_rows}==inspect.keys()
    put(root/"map-offer-evidence.json",dict(cases=all_rows,counts=Counter(r["verdict"] for r in all_rows)))
    name=root/"regional-context-decisions.ndjson"
    name.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in all_rows if r["verdict"]!="unresolved"))
    put(root/"archive-prefix-comparison.json",{
        "december":{"source":"https://s3.amazonaws.com/weruns/forfun/Kickstarter/Kickstarter_2017-12-15T10_20_51_610Z.json.gz",
                    "total_compressed_bytes":150830527,"prefix_bytes":4000000,"original_rows":5290,
                    "unreviewed_with_pitch":2059,"already_observed_text":1761,"text_variants_on_known_ids":203,"positive_offer_under_prior_test":0},
        "april":{"source":"https://s3.amazonaws.com/weruns/forfun/Kickstarter/Kickstarter_2017-04-15T22_21_18_122Z.json.gz",
                 "total_compressed_bytes":141587505,"prefix_bytes":4000000,"original_rows":4997,
                 "unreviewed_with_pitch":1811,"already_observed_text":1592,"text_variants_on_known_ids":209,"positive_offer_under_prior_test":0},
        "limit":"Non-random archive prefixes. Results measure the sample only. The prefix contains original titles and blurbs but no creator body or pledge text; full bulk download was not selected from the observed marginal yield.",
        "archive_catalog":"https://webrobots.io/kickstarter-datasets/"
    })
    put(root/"material-checks.json",{
        "original_archive_media":target+"/original-creator-budget-audit.json",
        "original_boomstarter_purpose":target+"/original-boomstarter-creator-audit.json",
        "proof_of_project_scope":target+"/map-offer-evidence.json",
        "probe":target+"/archive-prefix-comparison.json",
        "next":"Compare date-anchored original body sources beyond the existing high-overlap 2017 snapshots with the saved archived original record cursor; retain missing or contested rows separately."
    })
    put(root/"method.json",{
        "method_audit":{"Kickstarter":"The original author goal clause describes what the funds produce. Corroborate that exact output by worked scope and explicit original reward fulfilment, or identify specific scope from primary campaign and publisher rules.","Boomstarter":"Archive witness for an actual launch and a concrete author budget clause with specific physical production activity."},
        "updates":{"kickstarter":{"last_primary_budget_ref":target+"/original-creator-budget-audit.json",
                                  "last_bulk_probe":target+"/archive-prefix-comparison.json"},
                   "boomstarter":{"last_primary_budget_ref":target+"/original-boomstarter-creator-audit.json"}}
    })
    (root/"story-report.txt").write_text(
        "В сохранённых оригиналах Kickstarter и Boomstarter проверены прямые заявления авторов о финансируемой работе и подтверждения результата. "
        "[Kickstarter](original-creator-budget-audit.json) · [Boomstarter](original-boomstarter-creator-audit.json).\n\n"
        "В **Stars Without Number: Revised Edition** подтверждены генерация и заполнение звёздного сектора на сетке 8 × 10 и расчёт межзвёздного перехода по гексам. "
        "У оригинального запуска редакции **3 143 спонсорства**. Свидетельство относится к космическому сектору и сохранено отдельно от оценки наземных регионов. "
        "[Кампания и правила](map-offer-evidence.json).\n\n"
        "В двух пробных фрагментах архивов Kickstarter 2017 года нашлось 412 наблюдений новых вариантов текста по известным ID. "
        "Проверка тем же правилом не дала готовых решений в пробах. [Сравнение](archive-prefix-comparison.json).\n"
    )


if __name__=="__main__":
    main(Path(sys.argv[1]))
