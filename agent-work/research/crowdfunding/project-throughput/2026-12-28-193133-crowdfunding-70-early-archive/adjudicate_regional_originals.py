"""Reproduce the reviewed case decisions against exact native originals and the prior population."""
import gzip
from collections import defaultdict
from hashlib import file_digest
import json
from pathlib import Path
import sys
from screen_bulk_originals import evidence

folder = Path(sys.argv[1])
judgments = json.loads((folder / "regional-judgments.json").read_text())
with gzip.open(folder / "prior-replay-cache.json.gz", "rt") as source:
    replay = json.load(source)
with gzip.open(folder / "legacy-credited-native.json.gz", "rt") as source:
    credited = set(map(str, json.load(source)))
credited.update(str(native) for platform, native in replay["native_keys"] if platform == "Kickstarter")
population = {year: set(map(str, native)) for year, native in replay["named_population"].items()}
found = defaultdict(list)
for path in sorted(folder.glob("original-warcs-*.ndjson")):
    with path.open() as stream:
        for record in map(json.loads, stream):
            native = str(record.get("native_id"))
            if not record.get("error") and native in judgments:
                found[native].append(record)
resolved = []
review = []
for native, originals in found.items():
    record = max(originals, key=lambda row: len(row["story"]))
    case = dict(judgments[native])
    preview = case.pop("local_preview_for_digest", None)
    if preview and (folder / "primary" / preview).exists():
        with (folder / "primary" / preview).open("rb") as stream:
            case["checked_public_preview_sha256"] = file_digest(stream, "sha256").hexdigest()
    result = {**evidence(record), **case}
    same_launch = len({(row["route"], row["launch_utc"]) for row in originals}) == 1
    witnesses = case.get("source_witnesses", {"story": case.get("source_tokens", [])})
    fields = {
        "story": record["story"], "blurb": record["blurb"],
        "rewards": " ".join(record["rewards"]),
    }
    confirmed = all(
        key in fields and terms and all(term.casefold() in fields[key].casefold() for term in terms)
        for key, terms in witnesses.items()
    ) and bool(witnesses)
    row_year = record["launch_utc"][:4]
    known = native in population.get(row_year, set())
    result["counts_towards_reviewed"] = bool(
        case.get("verdict") and same_launch and confirmed and known and native not in credited
    )
    if result["counts_towards_reviewed"]:
        resolved.append(result)
    review.append(result)

(folder / "regional-review.json").write_text(json.dumps(review, ensure_ascii=False, indent=2) + "\n")
with (folder / "regional-source-decisions.ndjson").open("w") as stream:
    for row in resolved:
        print(json.dumps(row, ensure_ascii=False), file=stream)
ids = {row["native_id"] for row in resolved}
for name in ("kickstarter-bulk-decisions.ndjson", "kickstarter-bulk-open-holds.ndjson"):
    path = folder / name
    with path.open() as stream:
        lines = [line for line in stream if json.loads(line)["native_id"] not in ids]
    path.write_text("".join(lines))
print({"regional_cases": len(review), "distinct_resolved": len(resolved)}, flush=True)
