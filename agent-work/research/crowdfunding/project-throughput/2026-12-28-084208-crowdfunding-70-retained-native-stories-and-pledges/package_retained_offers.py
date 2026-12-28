"""Publish manually resolved archive candidates and a compact, reproducible residual cursor."""
from collections import Counter
import csv
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import sys


def rows(path):
    with path.open() as stream:
        return [json.loads(line) for line in stream]


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def main(folder):
    config = json.loads((folder/"stage-config.json").read_text())
    reference = config["directory"]
    KS = "kickstarter-stocked-products-decisions.ndjson"
    ROUND = "retained-closed-round-decisions.ndjson"
    REGION = "retained-regional-decisions.ndjson"
    ULULE = "ulule-original-budget-items-decisions.ndjson"
    adjudications = json.loads((folder/"regional-offer-decisions.json").read_text())
    regional = rows(folder/"regional-candidate-triage.ndjson")
    assert set(adjudications) == {str(r["native_id"]) for r in regional}
    evidence = []
    for row in regional:
        verdict = adjudications[str(row["native_id"])]
        record = {k:v for k,v in row.items() if k != "reason"}
        record.update(verdict=verdict["status"], reason=verdict["basis"], **{k:v for k,v in verdict.items()
                                                                          if k not in ("status","basis")})
        if record["verdict"] != "unresolved":
            record["rule"] = "primary_campaign_offer_and_rules_review"
        evidence.append(record)
    valid = [r for r in evidence if r["verdict"] != "unresolved"]
    with (folder/REGION).open("w") as stream:
        for record in valid:
            print(json.dumps(record,ensure_ascii=False),file=stream)
    save(folder/"regional-review.json", {
        "scope": "Native campaign offers that explicitly mention a regional hex marker in retained primary text.",
        "cases": evidence, "counts":dict(Counter(r["verdict"] for r in evidence)),
        "reference_basis":"Archived native ID, original launch date and recorded source SHA. Linked publisher/campaign pages corroborate offer mappings where available.",
    })
    accepted = {str(r["native_id"]) for log in (KS,ROUND,REGION) for r in rows(folder/log)}
    unresolved = rows(folder/"retained-creator-story-unresolved.ndjson")
    manifests = sorted({r["prior_source_checkpoint"] for r in unresolved})
    codes = {loc:i for i,loc in enumerate(manifests)}
    outcomes, residual = Counter(), io.StringIO(newline="")
    writer = csv.writer(residual,delimiter="\t",lineterminator="\n")
    writer.writerow(("native_id","source_checkpoint_ordinal","local_row","reason"))
    for row in unresolved:
        if str(row["native_id"]) in accepted:
            continue
        reason = "regional_scope_open_after_primary_review" if str(row["native_id"]) in adjudications else row["reason"]
        writer.writerow((row["native_id"],codes[row["prior_source_checkpoint"]],row["retained_local_row"],reason))
        outcomes[reason] += 1
    (folder/"retained-original-residual.tsv.gz").write_bytes(gzip.compress(residual.getvalue().encode(),mtime=0))
    source = folder/"retained-creator-unreviewed.ndjson"
    with source.open("rb") as stream:
        frame_sha = sha256()
        for block in iter(lambda:stream.read(2**20), b""):
            frame_sha.update(block)
    audit = json.loads((folder/"retained-creator-inventory-audit.json").read_text())
    residual_count = sum(outcomes.values())
    assert len(accepted) + residual_count == audit["distinct_remaining_native_ids"]
    save(folder/"retained-original-cursor.json",{
        "source_frame_sha256":frame_sha.hexdigest(),
        "Source":reference+"/retained-creator-inventory-audit.json",
        "scope":"Released native checkpoint ancestry, matched capture URL and SHA, title/route/date agreement, exact historical named census membership.",
        "processed_frame_size":len(accepted)+residual_count,
        "closed_after_local_offer_review_before_final_dedup":len(accepted),
        "residual_with_source_locator":residual_count,
        "by_reason":dict(outcomes),
        "checkpoint_ordinals":manifests,
        "cursor_file":reference+"/retained-original-residual.tsv.gz",
        "next":"Apply distinct positive proof families for remaining transport, household equipment, instruments and non-map operating software to original creator and native reward fields. Keep unresolved regional rows on primary rules checks."
    })
    save(folder/"material-checks.json",{
        "method":"Each negative requires affirmative original evidence of a concrete product, production, or closed match outside the target. An original author's claimed product is corroborated by original context or a public native pledge. The candidate screen was tested against named cases and mixed-format false positives were withheld.",
        "retained_format_tests":reference+"/retained-offer-screen-audit.json",
        "retained_format_manual_holds":reference+"/retained-format-adjudication.json",
        "closed_match_tests":reference+"/retained-closed-round-audit.json",
        "regional_review":reference+"/regional-review.json",
        "ulule_operation_tests":reference+"/ulule-operating-evidence-audit.json",
        "budget_witness":"Paid reward ID and source content hash joined to a released original Ulule API read cursor.",
        "decision_files":[KS,ROUND,REGION,ULULE]
    })
    save(folder/"method.json",{
        "method_audit":{
            "Kickstarter":"Replay all native and route decisions; verify archived capture hash and original launch census before offer adjudication. Require positively identified deliverable, funded operation and reward. Explicitly regional mentions receive direct campaign or publisher review.",
            "Ulule":"Match original API body and native paid reward ID to the released source cursor. Require the creator's stated operation, budget and related deliverable."
        },
        "updates":{
            "kickstarter":{
                "next":"Continue the largest available original archive residual with distinct product scope, full paid rewards and deduplicated native identity, then compare new batches with other stocked platforms.",
                "retained_original_residual_cursor":reference+"/retained-original-cursor.json",
            },
            "ulule":{
                "last_verified_operation_ref":reference+"/ulule-operating-evidence-audit.json",
            }
        }
    })
    passage = [
        f"Повторно использованы оригинальные страницы {audit['distinct_remaining_native_ids']:,} ещё открытых запусков Kickstarter. У {audit['distinct_with_creator_body_at_least_200_characters']:,} есть содержательный текст автора, у {audit['distinct_with_known_public_reward_descriptions']:,} — описания вознаграждений. Сначала сверены идентификаторы с реестром и предыдущими решениями. [Аудит источников](retained-creator-inventory-audit.json).",
        "Решения опираются на предмет финансирования, производственные детали и назначение вознаграждения. Для закрытых настольных матчей подтверждены ход, действие и условие победы. [Проверка форматов](retained-offer-screen-audit.json) · [Настольные матчи](retained-closed-round-audit.json).",
        "Для **The Perilous Wilds** проверено соответствие оригинальному Kickstarter-запуску **Perilous Journeys** и зафиксировано **635 валовых спонсорств**. Это прежняя находка по дополнению Dungeon World, теперь с проверенным финансированием и включением в реестр разобранных. Оригинальные материалы дают опциональную региональную сетку для создания и наполнения карты. [Доказательства и 28 других проверок](regional-review.json).",
        "На Ulule подтверждён запуск **La Fabrique Qui Pique**. Бюджет на ульи и платное вознаграждение в виде мёда описывают оригинальное предложение. [Сверка](ulule-operating-evidence-audit.json).",
        f"В следующую партию можно взять {residual_count:,} открытых нативных карточек. Сохранены причины, локаторы и точный список архивных источников. [Курсор](retained-original-cursor.json)."
    ]
    passage = [line.replace(",", "\u202f") if index in (0,4) else line for index,line in enumerate(passage)]
    passage[0] = passage[0].replace("автора\u202f у", "автора, у")
    (folder/"story-report.txt").write_text("\n\n".join(passage)+"\n")
    save(folder/"inputs.json", {
        "stage": config["id"], "previous_checkpoint":config["previous"],
        "kickstarter_manifest":reference+"/retained-creator-inventory-audit.json",
        "kickstarter_named_census":"agent-work/research/crowdfunding/project-throughput/2026-12-20-172507-launch-summary.json",
        "ulule_prior_signed_read_cursor":"agent-work/research/crowdfunding/project-throughput/2026-12-27-181647-crowdfunding-70-ulule-reward-bulk/reward-read-cursor.json",
        "code":["inventory_retained_creator_stories.py","adjudicate_retained_creator_stories.py","adjudicate_closed_round_rules.py","adjudicate_ulule_operations.py","package_retained_offers.py"],
        "frame_hash":frame_sha.hexdigest()
    })


if __name__ == "__main__":
    main(Path(sys.argv[1]))
