"""Recompute the four v8 crowdfunding rankings from the pinned v7 ranking."""
import argparse
from collections import defaultdict
from copy import deepcopy
import csv
from hashlib import sha256
import json
from math import expm1
from pathlib import Path
from urllib.parse import urlsplit

AXES = ("create", "develop", "play_now")
ALL_AXES = (*AXES, "overall")
EPSILON = 1e-8


def read(path):
    return json.loads(path.read_bytes())


def identity(value):
    """Match native names and canonical publisher routes across archived alias forms."""
    value = value.strip()
    if "://" in value:
        url = urlsplit(value)
        host = url.netloc.casefold().removeprefix("www.")
        route = url.path.strip("/").casefold()
        if host == "kickstarter.com" and route.startswith("projects/"):
            return "kickstarter-slug:" + route.split("/")[2]
        if host == "gameontabletop.com" and route.startswith("cf"):
            return "game on tabletop:" + route.split("/")[0].removeprefix("cf")
        if host == "backerkit.com" and route.startswith("c/projects/"):
            return "backerkit:" + "/".join(route.split("/")[:4])
        return host + "/" + route
    value = value.casefold()
    if value.startswith("kickstarter:/projects/"):
        return "kickstarter-slug:" + value.split("/")[3]
    return value.replace("backerkit:/c/", "backerkit:c/")


def rank(rows, score):
    ordered = sorted(rows, key=lambda row: (-score(row), row["id"]))
    pos = 0
    while pos < len(ordered):
        end = pos + 1
        while end < len(ordered) and abs(score(ordered[pos]) - score(ordered[end])) < EPSILON:
            end += 1
        for line in range(pos, end):
            ordered[line]["position"] = line + 1
            ordered[line]["rank"] = (pos + end + 1) / 2
        pos = end
    return ordered


def recompute_utility(row):
    row["D"] = row["M"] * row["p"] * row["T"]
    row["U"] = row["D"] * row["R"] * row["C"]


def scaled_sponsorships(campaigns, mode):
    return sum(row["n"] * (mode["q"] if row["nature"] == "mixed_package_proxy" else 1)
               for row in campaigns)


def calculate(axes, mode, evidence):
    rows = {axis: {r["id"]: deepcopy(r) for r in axes[axis]} for axis in AXES}
    groups = defaultdict(list)
    for row in evidence:
        groups[row["type"], row["target"]].append(row)
    for (kind, target), campaigns in groups.items():
        applicable = {axis for r in campaigns for axis in r["axes"]}
        for axis in applicable:
            evidence_rows = [r for r in campaigns if axis in r["axes"]]
            keys = [r["key"] for r in evidence_rows]
            demand = scaled_sponsorships(evidence_rows, mode)
            modeled = demand * mode["K"] * mode["G"]
            n_reported = sum(r["n"] for r in evidence_rows)
            if kind == "new_format":
                assert axis == "play_now" and target not in rows[axis]
                exemplar = rows[axis]["MAUS"]
                row = {k: exemplar[k] for k in ("T", "R", "C")}
                row.update(id=target, title=campaigns[0]["title"], role="separate_format", p=mode["ready"],
                           M=modeled, N=n_reported, K=mode["K"], G=mode["G"])
                rows[axis][target] = row
            else:
                row = rows[axis][target]
                if kind == "format_extension":
                    assert axis == "play_now" and 0 < row["p"] <= 1
                    row["M"] += modeled
                else:
                    assert kind == "core_delta" and row["M"] > 0
                    row["p"] += (1 - row["p"]) * -expm1(-mode["w"] * modeled / row["M"])
            row["v8_campaign_input"] = {
                "keys": keys, "gross_or_verified_tier_pledges": n_reported,
                "modeled_sponsorships_after_q": demand, "B": modeled,
                "q": mode["q"], "w": mode["w"],
            }
            recompute_utility(row)

    cohort = {r["id"]: r for r in axes["overall"]}
    restricted = {}
    for axis in AXES:
        restricted[axis] = {r["id"]: r["rank"]
                            for r in rank([rows[axis][key].copy() for key in cohort], lambda r: r["U"])}
    result = {axis: rank(list(rows[axis].values()), lambda r: r["U"]) for axis in AXES}
    overall = []
    for key, before in cohort.items():
        observed = {axis: restricted[axis][key] for axis in AXES}
        mean = sum(observed.values()) / len(AXES)
        overall.append({"id": key, "title": before["title"], "mean_axis_rank": mean,
                        "negative_mean": -mean, "scenario_ranks": observed})
    result["overall"] = rank(overall, lambda r: -r["mean_axis_rank"])
    return result


def compare(before, after, evidence):
    movements = {}
    for axis in ALL_AXES:
        prior = {r["id"]: r for r in before[axis]}
        score_field = "mean_axis_rank" if axis == "overall" else "U"
        records = []
        for r in after[axis]:
            old = prior.get(r["id"], {})
            old_score, new_score = old.get(score_field), r[score_field]
            score_changed = old_score is None or abs(old_score - new_score) > EPSILON
            if score_changed or old.get("rank") != r["rank"]:
                pertinent = [e for e in evidence if e["target"] == r["id"]
                             and (axis == "overall" or axis in e["axes"])]
                records.append({
                    "id": r["id"], "title": r["title"], "before": old.get("rank"), "after": r["rank"],
                    "score_before": old_score, "score_after": new_score,
                    "entered_top20": r["position"] <= 20 < old.get("position", 999),
                    "left_top20": old.get("position", 999) <= 20 < r["position"],
                    "campaign_keys": [e["key"] for e in pertinent],
                    "reason": "new_confirmed_campaign_evidence" if pertinent and score_changed
                              else "relative_rank_displacement",
                })
        movements[axis] = records
    return movements


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, default=Path("../final-2026-12-27-v7-65/rankings.json"))
    parser.add_argument("--calibration", type=Path, default=Path("../final-2026-12-26-v6-gross/inputs.json"))
    parser.add_argument("--coverage", type=Path, default=Path("coverage.json"))
    parser.add_argument("--output", type=Path, default=Path("."))
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    evidence = read(args.output / "evidence.json")
    coverage = read(args.coverage)
    count = coverage["project_throughput"]
    assert coverage["checkpoint_ref"] == evidence["coverage_ref"]
    assert 10 * count["reviewed_unique"] >= 7 * count["known_unique"]
    baseline = read(args.baseline)
    modes = read(args.calibration)["modes"]
    assert set(baseline["full"]) == set(modes)
    prior_keys = {identity(k) for k in evidence["baseline_campaign_keys"]}
    admitted = evidence["admitted"]
    keys = [identity(r["key"]) for r in admitted]
    source_keys = [identity(r["sources"][0]) for r in admitted]
    assert len(set(keys)) == len(keys) == len(set(source_keys))
    assert not (set(keys) | set(source_keys)) & prior_keys, (set(keys) | set(source_keys)) & prior_keys
    assert all(r["sources"] and r["source_ref"] in evidence["basis_refs"] for r in admitted)
    assert all(isinstance(r["n"], int) and 0 < r["n"] <= r["gross"] for r in admitted)
    assert not set(keys) & {identity(r["key"]) for r in evidence["held"]}
    ranked, movement = {}, {}
    for label, mode in modes.items():
        old = baseline["full"][label]
        empty = calculate(old, mode, [])
        assert not any(compare(old, empty, []).values()), (label, "v7 reproduction failed")
        result = calculate(old, mode, admitted)
        assert all(len(rr) >= 20 and len(rr) == len({row["id"] for row in rr}) for rr in result.values())
        assert not any("LITM_BTW" == row["id"] for row in result["overall"])
        assert abs(next(r["U"] for r in result["play_now"] if r["id"] == "LITM_BTW") -
                   next(r["U"] for r in old["play_now"] if r["id"] == "LITM_BTW")) < EPSILON
        ranked[label] = result
        movement[label] = compare(old, result, admitted)
    write_json(args.output / "rankings.json", {
        "version": "v8-70", "status": evidence["status"], "coverage_ref": evidence["coverage_ref"],
        "baseline_sha": evidence["baseline_sha"], "modes": modes,
        "top20": {mode: {a: rows[:20] for a, rows in result.items()} for mode, result in ranked.items()},
        "full": ranked,
    })
    write_json(args.output / "movements.json", movement)
    with (args.output / "movements.csv").open("w", encoding="utf-8", newline="") as out:
        fields = ["calibration", "scenario", "id", "title", "before", "after", "score_before", "score_after",
                  "entered_top20", "left_top20", "campaign_keys", "reason"]
        writer = csv.DictWriter(out, fieldnames=fields)
        writer.writeheader()
        for label, scenarios in movement.items():
            for axis, changes in scenarios.items():
                for row in changes:
                    writer.writerow({"calibration": label, "scenario": axis, **row,
                                     "campaign_keys": "|".join(row["campaign_keys"])})
    write_json(args.output / "verification.json", {
        "coverage_integer_gate": {"lhs": 10 * count["reviewed_unique"], "rhs": 7 * count["known_unique"]},
        "pinned_baseline_sha256": sha256(args.baseline.read_bytes()).hexdigest(),
        "pinned_calibration_sha256": sha256(args.calibration.read_bytes()).hexdigest(),
        "coverage_sha256": sha256(args.coverage.read_bytes()).hexdigest(),
        "evidence_sha256": sha256((args.output / "evidence.json").read_bytes()).hexdigest(),
        "comparison": "exact v7 scores, midranks and cohort reproduced with an empty overlay",
        "admitted_unique_campaigns": len(keys), "baseline_campaign_key_overlap": 0,
        "unresolved_or_non_numeric": len(evidence["held"]),
        "per_mode_axis_sizes": {mode: {axis: len(rows) for axis, rows in v.items()} for mode, v in ranked.items()},
    })


if __name__ == "__main__":
    main()
