"""Draw disjoint reproducible archive slices after blocking every accepted prior native ID."""
import argparse
from hashlib import sha256
import gzip
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import re
RECONCILIATION_REF = Path(
    "agent-work/research/crowdfunding/project-throughput/"
    "2026-12-26-182829-crowdfunding-65/reconcile.py"
)
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("before", type=Path)
    parser.add_argument("index", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--exclude", type=Path, action="append", default=[])
    parser.add_argument("--sort-specific-offers", action="store_true")
    parser.add_argument("--count", type=int, default=235)
    parser.add_argument("--ordered-by", choices=("priority", "archive"), default="priority")
    parser.add_argument("--cohort", choices=("early", "later"), default="early")
    args = parser.parse_args()
    spec = spec_from_file_location("historic_campaigns", args.repo / RECONCILIATION_REF)
    if spec is None or spec.loader is None:
        raise ValueError(f"Cannot load the pinned historical replay program {RECONCILIATION_REF}")
    reconciliation = module_from_spec(spec)
    spec.loader.exec_module(reconciliation)
    audit, accepted = reconciliation.replay(args.repo, args.before)
    root = args.repo / reconciliation.CROWDFUNDING
    guard = {native for platform, native in accepted if platform == "Kickstarter"}
    extra = root / "2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
    for part in reconciliation.read(extra)["parts"]:
        guard.update(int(native) for native in reconciliation.read(args.repo / part["ref"]).get("Kickstarter", [])
                     if str(native).isdigit())
    for file in sorted(root.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson")) + args.exclude:
        for record in reconciliation.read(file):
            guard.add(int(record["native_id"]))
    pool = []
    with gzip.open(args.index, "rt") as file:
        for line in file:
            row = json.loads(line)
            is_early = row["launch_utc"][:4] <= "2018"
            if int(row["native_id"]) in guard or is_early != (args.cohort == "early"):
                continue
            if len(row["pitch"].split()) < 25:
                continue
            if re.search(r"\b(?:part [Ii12]|volume [Ii12]|ver\. 2|2nd edition|episode [Ii12]|round two|relaunch|retry|re.attempt|last attempt|fund again|second campaign|franchise|add.on|sequel|reboot|d20|wargame|compendium|rules|codex|in the world of|prologue)\b", row["title"] + " " + row["pitch"], re.I):
                continue
            pool.append(row)
    if args.ordered_by == "archive":
        pool.sort(key=lambda row:(row["archive_member"],row["source_csv_line"]))
    else:
        pool.sort(key=lambda row: sha256(f"stocked-{args.cohort}-2026-12-26-corrected:{row['native_id']}".encode()).digest())
    if args.sort_specific_offers:
        marker = re.compile(r"\b(?:bracelet|pottery|dog collar|recipe|coffee|amplifier|headphones|photographic|documentary|workshop|stainless steel|printed cotton|blanket|bakers?|sculpture|tattoo studio|guitar|novel|pillow|soy candles|shawl|kitchen|camera|bike|bicycle|short film|concert|classroom|exhibition|iPhone|children'?s book|soap)\b",re.I)
        pool.sort(key=lambda row: (
            0 if marker.search(row["title"]) and marker.search(row["pitch"]) else
            1 if marker.search(row["title"]+" "+row["pitch"]) else 2
        ))
    with args.output.open("w") as file:
        for row in pool[:args.count]:
            print(json.dumps(row, ensure_ascii=False), file=file)
    print(json.dumps({"eligible":len(pool), "guard_keys":len(guard),
                      "selected":min(len(pool), args.count),
                      "audited_checkpoints":len(audit["audit"])}))
if __name__ == "__main__":
    main()
