"""Package original media and other-platform credit verification for the scoped checkpoint."""
from collections import Counter
import json
from pathlib import Path
import sys


def load(path):
    return json.loads(path.read_text())


def put(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")


def main(root):
    config=load(root/"stage-config.json")
    dest=config["directory"]
    offsets=load(root/"legacy-credit-audit.json")
    media=load(root/"original-linear-media-audit.json")
    manual=load(root/"manual-format-holds.json")
    input_ledger=root/"original-linear-media-decisions.ndjson"
    decisions=[row for row in map(json.loads,input_ledger.open()) if str(row["native_id"]) not in manual]
    input_ledger.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in decisions))
    selected=[json.loads(line) for line in (root/"selected-original-context-decisions.ndjson").open()]
    reviewed_count=len(decisions)+len(selected)
    media.update(after_manual_review=len(decisions), additional_manual_context_decisions=len(selected),
                 unresolved_after_all_current_format_tests=media["eligible_original_campaigns"]-reviewed_count,
                 manual_holds=manual,
                 accepted_by_rule=dict(Counter(row["rule"] for row in decisions)),
                 original_sources="agent-work/research/crowdfunding/project-throughput/2026-12-28-084208-crowdfunding-70-retained-native-stories-and-pledges/retained-creator-inventory-audit.json")
    put(root/"original-linear-media-audit.json",media)
    relative_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-084208-crowdfunding-70-retained-native-stories-and-pledges/retained-original-cursor.json"
    put(root/"material-checks.json",{
        "other_platform_replay":dest+"/legacy-credit-audit.json",
        "recorded_original_credits":dest+"/legacy-other-credited-native.json.gz",
        "creator_media_original_proofs":dest+"/original-linear-media-audit.json",
        "exact_original_context":dest+"/selected-original-context-evidence.json",
        "pending_native_ids":relative_previous,
        "next":"Apply the new Kickstarter and other-platform exact historical credit guards. The largest saved verified original campaign-text residual has an indexed archive and separate reasons. Source new full first-party offer text and reward descriptions for the held native records. Retain the previously unresolved retrieval windows if there is no new source.",
    })
    remaining=media["eligible_original_campaigns"]-reviewed_count
    put(root/"method.json",{
        "method_audit":{
            "Kickstarter":"Original creator story role, named linear format and independent paid/public fulfilment establish produced documentary, fixed printed work or performance. Review mixed media by exact campaign context and reconcile native credits first.",
            "Other platforms":"Trace every exact manifest with matching counted rows back from the cumulative pre-sprint snapshot. Compare matching platform/native ID pairs to later credited rows, subtract evidenced repeated entries and preserve both source locators."
        },
        "updates":{
            "gamefound":{"exact_legacy_credit_audit_ref":dest+"/legacy-credit-audit.json",
                         "next":"Load the exact original Gamefound credit guard and apply the archived direct offer and deliverable criteria to newly readable campaigns."},
            "historical_platform_dedup":{"exact_credits_ref":dest+"/legacy-other-credited-native.json.gz",
                                          "proof_ref":dest+"/legacy-credit-audit.json"},
            "kickstarter":{"last_media_evidence_ref":dest+"/original-linear-media-audit.json",
                           "retained_archive_campaigns_without_current_verdict":remaining,
                           "next":"Use expanded historical native IDs and the saved exact residual cursor. Prioritize a new source rich in original creator story or pledge details. Short summary-only copies have low marginal yield."}
        }
    })
    n=offsets["exact_credit_matches"]
    platforms=offsets["exact_predecessor_ids_by_platform"]
    as_num=lambda number:f"{number:,}".replace(",","\u202f")
    story=[
        f"В архивных манифестах подтверждены {as_num(sum(platforms.values()))} ранее учтённых идентификаторов на {len(platforms)} площадках вне Kickstarter. Снято {as_num(n)} повторных начислений Gamefound, ссылающихся на те же нативные ID. [Сверка](legacy-credit-audit.json) · [Поимённый список](legacy-credit-matches.ndjson.gz).",
        f"Оригиналы Kickstarter дали ещё {as_num(reviewed_count)} решений по изданиям, фильмам, выступлениям и смежным форматам. Изучены предмет финансирования, описание автора и доступные вознаграждения. [Аудит](original-linear-media-audit.json) · [Решения по формату](selected-original-context-evidence.json).",
        f"В сохранённой партии остаётся {as_num(remaining)} кампаний Kickstarter без достаточного основания по применённым правилам. Следующий проход использует их архивные локаторы и обновлённый список уже зачтённых ID. Для смешанных предложений нужны исходные тексты или условия вознаграждений. [Курсор](../2026-12-28-084208-crowdfunding-70-retained-native-stories-and-pledges/retained-original-cursor.json)."
    ]
    (root/"story-report.txt").write_text("\n\n".join(story)+"\n")


if __name__=="__main__":
    main(Path(sys.argv[1]))
