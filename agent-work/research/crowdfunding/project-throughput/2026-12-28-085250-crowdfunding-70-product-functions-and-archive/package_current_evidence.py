"""Reproduce the expanded original-source review and exact historical coverage correction."""
from collections import Counter
import json
from pathlib import Path
import sys
import re

from reconcile import replay
from replay_expanded_legacy_credit import prior_credits

PATTERN=re.compile(r"\b(?:hexes|hexagon(?:al)? maps?|miles? per hex|hexagonal world|hex-by-hex|"
                   r"hexplor\w*|hexplorati\w*|keyed hex(?:es)?|hex-based explora\w*|hexagonal grid|"
                   r"wilderness (?:journeys?|exploration|travel|crawl(?:ing)?))\b",re.I)


def read(path):
    return json.loads(path.read_text())


def put(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")


def main(root, parent):
    config=read(root/"stage-config.json")
    dest=config["directory"]
    prev=Path(config["previous"])
    examined=read(root/"original-regional-context-decisions.json")
    thresholds=read(root/"quality-holds.json")
    _, existing=replay(Path("batch70/repo"),prev)
    older,_=prior_credits(Path("batch70/repo"))
    registered={str(r["native_id"]) for r in map(json.loads,(parent/"regional-candidate-triage.ndjson").open())}
    regional=[]
    for row in map(json.loads,(parent/"retained-creator-unreviewed.ndjson").open()):
        native=str(row["native_id"])
        if native in registered or native not in examined:
            continue
        visible=" ".join((row["title"],row.get("blurb") or "",row.get("story") or "",*(row.get("rewards") or [])))
        match=PATTERN.search(visible)
        assert match,native
        detail=examined[native]
        scope={k:row.get(k) for k in ("platform","native_id","title","launch_utc","canonical_url","archive_url",
                  "source_sha256","prior_source_checkpoint","retained_local_row")}
        key=("Kickstarter",int(native))
        record={**scope,**detail,"observed_keyword":match.group(),"rule":"original_archive_primary_scope_context"}
        if key in older:
            first, pos, summary=older[key]
            record["credited_predecessor"]=dict(source=first,row=pos,summary=summary)
        record["scope_reason_before_quality_guard"]=record["reason"]
        if native in thresholds:
            record.update(status="unresolved",reason=thresholds[native])
        regional.append(record)
    assert set(examined)=={str(r["native_id"]) for r in regional}
    covered = existing.keys() | older.keys()
    new_regional = [row for row in regional if row["status"]=="excluded" and
                    ("Kickstarter",int(row["native_id"])) not in covered]
    with (root/"original-regional-context-decisions.ndjson").open("w") as stream:
        for record in new_regional:
            print(json.dumps({**record,"verdict":"excluded"},ensure_ascii=False),file=stream)
    for file in ("original-product-decisions.ndjson","original-stock-pitch-decisions.ndjson",
                 "original-match-objectives-decisions.ndjson","original-ulule-expense-decisions.ndjson",
                 "original-boomstarter-activity-decisions.ndjson"):
        path=root/file
        rows=[r for r in map(json.loads,path.open()) if str(r["native_id"]) not in thresholds]
        path.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
    prior_review=read(parent/"regional-review.json")
    perilous=next(case for case in prior_review["cases"] if str(case["native_id"])=="1162002237")
    prior_confirmed="agent-work/research/crowdfunding/project-throughput/2026-12-22-051422-kickstarter-resume-kickstarter-perilous-wilds-original/manifest.json"
    assert ("Kickstarter",1162002237) in older
    perilous.update(status="already_credited_funding_enrichment",first_credited_manifest=prior_confirmed,
                    note="The older complete manifest declares one credited unique launch. The newer record verifies the campaign finances and must not add another reviewed launch.")
    put(root/"map-offer-evidence.json",dict(cases=regional,prior_batch_correction=perilous,
        scope="First-party original source, independently checked for ambiguous mentions. Use named keys for funding attribution and exclude records with unknown eligibility."))
    correction=read(root/"legacy-credit-audit.json")
    local_refs=(
        ("kickstarter_full_creator_inputs","original-product-audit.json"),
        ("kickstarter_creator_title_and_pitch","original-stock-pitch-audit.json"),
        ("kickstarter_finite_matches","original-match-objectives-audit.json"),
        ("ulule_named_original_expenses","original-ulule-expense-audit.json"),
        ("boomstarter_named_original_expenses","original-boomstarter-activity-audit.json"),
        ("regional_archive_context","map-offer-evidence.json"),
        ("manually_held_or_corrected","quality-holds.json"),
        ("exact_legacy_credits","legacy-credit-audit.json"),
    )
    put(root/"material-checks.json",{label:dest+"/"+name for label,name in local_refs})
    put(root/"method.json",{
        "method_audit":{
            "Kickstarter":"Verify known title and native ID, positive named final deliverable or an original finite match with components and a defined endpoint. Read exact context for tabletop offers. Replay newly supported historical singleton manifests and exact count equality for unambiguous old batch records.",
            "Ulule":"Match the distinct real activity stated by the creator and a specific original budget item; replay canonical route and native ID.",
            "Boomstarter":"Use an archived positive launch witness, campaign identity and creators' original proof of planned operating expenditure; replay native IDs and routes."
        },
        "updates":{"kickstarter":{
            "next":"Apply the expanded exact credited-ID guard before treating any residual native launch as new. Compare targeted full creator-source recovery with the unreviewed full text frame and use a materially new batch.",
            "historical_exact_credited_ids_ref":dest+"/legacy-credited-native.json.gz",
            "legacy_dedup_ref":dest+"/legacy-credit-audit.json",
            "last_original_material_checks":dest+"/material-checks.json"
        },"ulule":{"original_expense_source_ref":dest+"/original-ulule-expense-audit.json"},
          "boomstarter":{"last_primary_offer_check":dest+"/original-boomstarter-activity-audit.json"}}
    })
    put(root/"source-comparison.json",{
        "retained_kickstarter_originals": "The predecessor provides a native-ID residual cursor and published archive attempt anchors.",
        "stocked_original_kickstarter_title_pitch":"The preserved 315401-row frame was read without another archive download. Its full historic ID and route index was replayed.",
        "ulule_saved_creator_texts":"Local restored official API material and immutable named-launch locators.",
        "boomstarter_original_creator_fields":"Local retained copies whose source URL and checksum are archived in the published Boomstarter cursors.",
        "external_corpus_checks":[
            {"url":"https://www.icpsr.umich.edu/web/NADAC/studies/38050","description":"The public file contains 610015 administrative records but omits campaign names, descriptions and original URLs. The corresponding descriptive file has contractual access restrictions. These rows add no independent original offer evidence."},
            {"url":"https://data.mendeley.com/datasets/9r6v4hsc8x/1","description":"15006 global and 2272 EU rows drawn from 2022–2024. The published variable schema presents analysis metadata and locations, with no creator story."},
            {"url":"https://webrobots.io/kickstarter-datasets/","description":"Latest available release studied here is the 14 December snapshot, already stocked. The agreed recorded end date is 4 December 2026 UTC exclusive."}
        ],
        "remaining_strategy":"Use releases with original identity, source text and evidence of an actual launch. Preserve the older blocked capture queue for materially new source evidence."
    })
    lines=[
        "Проверены оригинальные предложения Kickstarter, включая оборудование, рабочие инструменты и настольные игры с установленной механикой и условием окончания. Отдельно проверены расходы по сохранившимся материалам Ulule и Boomstarter. [Метод и поимённые решения](material-checks.json).",
        f"Расширенная сверка старых манифестов выявила {correction['exact_credit_matches']:,} повторных начислений. Проверка добавила {correction['additional_exact_historical_credit_ids']:,} ID из ранее зачтённых манифестов в список для сверки повторов.".replace(",", "\u202f") + " [Сверка](legacy-credit-audit.json).",
        "Уточнено финансирование двух уже разобранных дополнений. The Perilous Wilds — 635 валовых спонсорств, с опциональной региональной сеткой для Dungeon World. Into the Wyrd and Wild — 1 542 валовых спонсорства, с процедурой наполнения лесного гекса и дорожек внутри него. Исходная версия второго дополнения системно нейтральна. [Карточки проверки](map-offer-evidence.json).",
        "Два дополнительных открытых набора проверены по составу полей. Поэтому следующий крупный проход требует доступных текстов автора или первичных условий вознаграждений с нативными ID. [Сравнение источников](source-comparison.json)."
    ]
    (root/"story-report.txt").write_text("\n\n".join(lines)+"\n")


if __name__=="__main__":
    main(*map(Path,sys.argv[1:3]))
