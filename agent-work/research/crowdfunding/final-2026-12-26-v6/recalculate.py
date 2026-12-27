"""Recalculate the v6 research candidate from pinned v5, evidence, and coverage.

Usage: python recalculate.py V5/ranking.json COVERAGE/summary.json evidence.json OUT
"""
import csv
import json
import math
import sys
from pathlib import Path

AXES = ("create", "develop", "play_now")
RATINGS = (*AXES, "overall")
EPSILON = 1e-8


def mean_tie_ranks(scores):
    ordered = sorted(scores, key=lambda key: (-scores[key], key))
    ranks = {}
    start = 0
    while start < len(ordered):
        end = start + 1
        score = scores[ordered[start]]
        while end < len(ordered) and abs(scores[ordered[end]] - score) < EPSILON:
            end += 1
        rank = (start + 1 + end) / 2
        ranks.update(dict.fromkeys(ordered[start:end], rank))
        start = end
    return ranks


def score(row, axis):
    p = row["axes"][axis]["p"]
    if p is None:
        return {"p": None, "D": None, "U": None}
    d = row["M"] * p * row["T"]
    return {"p": p, "D": d, "U": d * row["R"] * row["C"]}


def rankings(games, members):
    axis_rank = {
        axis: mean_tie_ranks({
            gid: games[gid]["axes"][i]["U"] for gid in members[axis]
        }) for i, axis in enumerate(AXES)
    }
    complete = members["overall"]
    overall_components = [
        mean_tie_ranks({gid: games[gid]["axes"][i]["U"] for gid in complete})
        for i in range(len(AXES))
    ]
    overall_rank = mean_tie_ranks({
        gid: -sum(component[gid] for component in overall_components) / len(AXES)
        for gid in complete
    })
    return {**axis_rank, "overall": overall_rank}, overall_components


def baseline_members(games):
    return {
        **{axis: {gid for gid, row in games.items() if row["ranks"][i] is not None}
           for i, axis in enumerate(AXES)},
        "overall": {gid for gid, row in games.items() if row["overall"] is not None},
    }


def pack(rank, position, row, axis_index, overall_components):
    result = {
        "position": position, "rank": rank, "M": row["M"], "T": row["T"],
        "R": row["R"], "C": row["C"],
    }
    if axis_index is not None:
        return {**result, **row["axes"][axis_index]}
    result["axes"] = {axis: row["axes"][i] for i, axis in enumerate(AXES)}
    if overall_components is not None:
        result["overall_axis_ranks"] = overall_components
        result["mean_axis_rank"] = sum(overall_components) / len(AXES)
    return result


def compare(variant, updates):
    old = {row["id"]: row for row in variant["rows"]}
    assert len(old) == len(variant["rows"])
    old_members = baseline_members(old)
    reproduced, old_components = rankings(old, old_members)
    for i, axis in enumerate(AXES):
        assert all(reproduced[axis][gid] == row["ranks"][i] for gid, row in old.items()
                   if row["ranks"][i] is not None), (variant["label"], axis)
    assert all(reproduced["overall"][gid] == old[gid]["overall"]
               for gid in old_members["overall"]), variant["label"]
    for axis, key in (("overall", "overall_order"), ("play_now", "ready_order")):
        ordered_ranks = [reproduced[axis][gid] for gid in variant[key]]
        assert ordered_ranks == sorted(reproduced[axis].values())

    new = {gid: {**row, "axes": [score(row, i) for i in range(len(AXES))]}
           for gid, row in old.items()}
    for gid, row in old.items():
        for i in range(len(AXES)):
            for key in ("D", "U"):
                value = row["axes"][i][key]
                if value is not None:
                    assert math.isclose(value, new[gid]["axes"][i][key], abs_tol=EPSILON)
                    new[gid]["axes"][i][key] = value

    members = {axis: set(values) for axis, values in old_members.items()}
    for gid, update in updates.items():
        new[gid]["scope_audit"] = update["new_applicability"]
        for i, axis in enumerate(AXES):
            if axis in update["ranked_axes"]:
                assert new[gid]["axes"][i]["U"] is not None
                members[axis].add(gid)
            else:
                members[axis].discard(gid)
                new[gid]["axes"][i] = {"p": None, "D": None, "U": None}
        members["overall"].discard(gid)
        if all(gid in members[axis] for axis in AXES):
            members["overall"].add(gid)

    common = {axis: old_members[axis] & members[axis] for axis in RATINGS}
    old_common, _ = rankings(old, common)
    new_common, _ = rankings(new, common)
    final, new_components = rankings(new, members)
    movement = []
    top20 = {}
    for axis in RATINGS:
        axis_index = AXES.index(axis) if axis in AXES else None
        ordered = {
            "old": sorted(old_members[axis], key=lambda gid: (reproduced[axis][gid], gid)),
            "new": sorted(members[axis], key=lambda gid: (final[axis][gid], gid)),
        }
        old_places = {gid: j for j, gid in enumerate(ordered["old"], 1)}
        new_places = {gid: j for j, gid in enumerate(ordered["new"], 1)}
        top20[axis] = []
        for gid in dict.fromkeys(ordered["new"] + ordered["old"] + list(updates)):
            old_rank, new_rank = reproduced[axis].get(gid), final[axis].get(gid)
            old_pos, new_pos = old_places.get(gid), new_places.get(gid)
            old_inner = ([x[gid] for x in old_components] if old_rank is not None
                         and axis == "overall" else None)
            new_inner = ([x[gid] for x in new_components] if new_rank is not None
                         and axis == "overall" else None)
            old_value = pack(old_rank, old_pos, old[gid], axis_index, old_inner)
            new_value = pack(new_rank, new_pos, new[gid], axis_index, new_inner)
            top_transition = ("entered_top20" if new_pos and new_pos <= 20 and
                              (old_pos is None or old_pos > 20) else
                              "left_top20" if old_pos and old_pos <= 20 and
                              (new_pos is None or new_pos > 20) else None)
            composition = ("admitted" if new_rank is not None and old_rank is None else
                           "removed" if old_rank is not None and new_rank is None else None)
            same_old = old_common[axis].get(gid)
            same_new = new_common[axis].get(gid)
            reason = ("applicability_and_cohort_entry" if composition else
                      "applicability_review" if gid in updates else
                      "score_change_on_common_cohort" if same_old != same_new else
                      "cohort_membership_or_tie_position" if old_value != new_value else
                      "unchanged")
            rec = {
                "scenario": variant["label"], "rating": axis, "id": gid,
                "title": old[gid]["title"], "before_v5": old_value,
                "after_v6": new_value, "common_cohort_rank_before": same_old,
                "common_cohort_rank_after": same_new, "cohort_change": composition,
                "top20_change": top_transition, "reason": reason,
                "scope_before": old[gid]["scope_audit"], "scope_after": new[gid]["scope_audit"],
                "scope_evidence": updates.get(gid, {}).get("source_refs", []),
            }
            movement.append(rec)
            if new_pos and new_pos <= 20:
                top20[axis].append({
                    "id": gid, "title": old[gid]["title"], **new_value,
                    "rank_v5": old_rank, "top20_change": top_transition,
                })
    return {
        "label": variant["label"],
        "cohorts": {axis: {"v5": len(old_members[axis]), "v6": len(members[axis]),
                           "common": len(common[axis])} for axis in RATINGS},
        "orders": {axis: [gid for gid, _ in sorted(final[axis].items(),
                                                   key=lambda pair: (pair[1], pair[0]))]
                   for axis in RATINGS},
        "top20": top20,
        "movements": movement,
    }


def mausritter_sensitivity(variants, baseline, evidence):
    result = []
    for before, after in zip(baseline["variants"], variants, strict=True):
        maus = next(row for row in before["rows"] if row["id"] == "MAUS")
        mode = evidence["v4_modes"][before["label"]]
        base = maus["axes"][2]["p"]
        for support in evidence["mausritter"]["sensitivity_accounts"]:
            for weight in (0, 0.25, 0.5, 1):
                m = maus["M"]
                b = support["N"] * mode["K"] * mode["G"]
                p = base + (1 - base) * -math.expm1(-weight * b / m)
                d = m * p * maus["T"]
                u = d * maus["R"] * maus["C"]
                rr = {
                    x["id"]: x["after_v6"]["U"] for x in after["movements"]
                    if x["rating"] == "play_now" and x["after_v6"]["rank"] is not None
                }
                rr["MAUS"] = u
                result.append({
                    "scenario": before["label"], "input": support["id"], "N": support["N"],
                    "K": mode["K"], "G": mode["G"], "B": b, "w": weight, "M": m,
                    "T": maus["T"], "R": maus["R"], "C": maus["C"], "p_v5": base,
                    "p_test": p, "D_test": d, "U_test": u,
                    "ready_rank_test": mean_tie_ranks(rr)["MAUS"], "applied_to_ranking": False,
                })
    return result


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def main():
    v5_path, coverage_path, evidence_path, output_path = map(Path, sys.argv[1:])
    baseline, coverage, evidence = [
        json.loads(path.read_text()) for path in (v5_path, coverage_path, evidence_path)
    ]
    output_path.mkdir(exist_ok=True, parents=True)
    total = coverage["project_throughput"]
    n, d = total["reviewed_unique"], total["known_unique"]
    assert n * 5 >= d * 3 and coverage["scope_coverage_status"] == "target_reached"
    assert sum(x["reviewed"] for x in coverage["platform_coverage"]) == n
    assert sum(x["minimum_known"] for x in coverage["platform_coverage"]) == d
    assert evidence["negative_signal"]["applied_multiplier"] == 1
    variants = [compare(variant, evidence["applicability_updates"])
                for variant in baseline["variants"]]
    result = {
        "version": "v6", "proposal_id": "HX-RSR-CF-HEX-RANK-20261226-v6",
        "status": "awaiting_owner_approval", "method": evidence["method_refs"],
        "threshold": {
            "coverage_status": coverage["scope_coverage_status"],
            "reviewed_unique": n, "known_unique": d, "pct": 100 * n / d,
            "known_ref": total["known_unique_evidence_ref"],
            "reviewed_ref": coverage["summary_ref"],
            "by_platform": coverage["platform_coverage"], "other_eight": coverage["other_eight"],
        },
        "negative_signal": evidence["negative_signal"],
        "spotlight": dict(baseline["spotlight"], label="Beyond the Woods / Legend in the Mist"),
        "variants": [{k: v for k, v in var.items() if k != "movements"} for var in variants],
        "movement_refs": [f"movements-{var['label']}-{axis}.ndjson"
                          for var in variants for axis in RATINGS],
        "baseline_reproduction": "All v5 scenario and overall places reproduced in three variants",
    }
    (output_path / "ranking.json").write_text(json.dumps(
        result, ensure_ascii=False, separators=(",", ":")) + "\n")
    for var in variants:
        for axis in RATINGS:
            rows = [row for row in var["movements"] if row["rating"] == axis]
            path = output_path / f"movements-{var['label']}-{axis}.ndjson"
            path.write_text("".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) +
                                    "\n" for row in rows))
    with (output_path / "movements.csv").open("w", newline="") as file:
        fields = ["scenario", "rating", "id", "title", "rank_v5", "rank_v6", "score_change",
                  "common_rank_v5", "common_rank_v6", "cohort_change", "top20_change", "reason",
                  "M_v5", "M_v6", "T_v5", "T_v6", "R_v5", "R_v6", "C_v5", "C_v6",
                  "p_v5", "p_v6", "D_v5", "D_v6", "U_v5", "U_v6"]
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        for var in variants:
            for row in var["movements"]:
                if row["reason"] == "unchanged":
                    continue
                old, new = row["before_v5"], row["after_v6"]
                values = {k: row[k] for k in ("scenario", "rating", "id", "title",
                                             "cohort_change", "top20_change", "reason")}
                for k in ("rank", "M", "T", "R", "C", "p", "D", "U"):
                    values[k + "_v5"], values[k + "_v6"] = old.get(k), new.get(k)
                    if k in ("p", "D", "U") and "axes" in old:
                        values[k + "_v5"] = json.dumps({a: old["axes"][a][k] for a in AXES})
                        values[k + "_v6"] = json.dumps({a: new["axes"][a][k] for a in AXES})
                values["common_rank_v5"] = row["common_cohort_rank_before"]
                values["common_rank_v6"] = row["common_cohort_rank_after"]
                values["score_change"] = old.get("U") != new.get("U") or old.get("axes") != new.get("axes")
                writer.writerow(values)
    write_json(output_path / "mausritter-sensitivity.json",
               mausritter_sensitivity(variants, baseline, evidence))


if __name__ == "__main__":
    main()
