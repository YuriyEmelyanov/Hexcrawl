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
    for file in sorted(root.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson")):
        for record in reconciliation.read(file):
            guard.add(int(record["native_id"]))
    pool = []
    with gzip.open(args.index, "rt") as file:
        for line in file:
            row = json.loads(line)
            is_early = row["launch_utc"][:4] <= "2018"
            if int(row["native_id"]) in guard or is_early != (args.cohort == "early"):
                continue
            if len(row["pitch"].split()) < 10:
                continue
            if re.search(r"\b(?:part [Ii12]|volume [Ii12]|ver\. 2|2nd edition|episode [Ii12]|round two|relaunch|retry|re.attempt|last attempt|fund again|second campaign|franchise|add.on|sequel|reboot|d20|wargame|compendium|rules|codex|in the world of|prologue)\b", row["title"] + " " + row["pitch"], re.I):
                continue
            pool.append(row)
    # Candidate priority only. A matching word never creates a verdict.
    positive = re.compile(r"\b(?:album|ep|cd|documentary|film|photo(?:graphy|book)|music|concert|t.shirt|hoodie|clothing|wear|wine|coffee|tea|restaurant|caf[eé]|food|cookbook|fitness|nutrition|guitar|salon|recipe|hiking|scuba|bicycle|socks|jewell?ery|diary|theater|musical|podcast|skateboard|piano|nonfiction|memoir|eyewear|bottles?|espresso|bakery|brewery|ceramics|pottery|painting|dental|gym|dance|barber|travel guide|baby clothes|backpack|yoga|boots|recording|chef|shirts?|pants|sneakers?|cooking|camera|tripod|technology|hardware|lighting|solar|garden|community|health|volunteer|handmade|workspace|app|website|mobile|soccer)\b",re.I)
    guard_text = re.compile(r"\b(?:table.?top|jdr|dnd|d20|rpg|game\w*|hex\w*|dungeons?|dragons?|wargame|miniatures?|dice|card game|rulebook|fantas\w*|expansion|quest|scenarios?|maps?|campaign setting|relaunch|retry|sequel|reprint|reboot|upgrade edition|cancelled|canceled|again)\b",re.I)
    pool = [r for r in pool if not guard_text.search(r["title"]+" "+r["pitch"]) and positive.search(r["title"])]
    if args.ordered_by == "archive":
        pool.sort(key=lambda row:(row["archive_member"],row["source_csv_line"]))
    else:
        pool.sort(key=lambda row: sha256(f"stocked-{args.cohort}-2026-12-26-corrected:{row['native_id']}".encode()).digest())
    with args.output.open("w") as file:
        for row in pool[:args.count]:
            print(json.dumps(row, ensure_ascii=False), file=file)
    print(json.dumps({"eligible":len(pool), "guard_keys":len(guard),
                      "selected":min(len(pool), args.count),
                      "audited_checkpoints":len(audit["audit"])}))
if __name__ == "__main__":
    main()
