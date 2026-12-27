import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

root = Path(__file__).parent
material = root / "dedup-source"


def parse_json(path):
    if path.suffix == ".gz":
        with gzip.open(path, "rt") as source:
            return json.load(source)
    return json.loads(path.read_text())


def record_ids(value):
    """Yield definite Kickstarter decisions from a saved publication."""
    if (
        isinstance(value, list) and len(value) >= 3
        and type(value[0]) is int and value[0] in range(2010, 2027)
        and type(value[1]) is int and isinstance(value[2], str)
        and not value[2].startswith("U:")
    ):
        yield value[1]
        return
    if isinstance(value, list):
        for row in value:
            yield from record_ids(row)
    if not isinstance(value, dict):
        return
    if "native_id" in value and value.get("platform", "Kickstarter") == "Kickstarter":
        status = str(value.get("status", value.get("verdict", value.get("v", value.get("decision", "")))))
        if status.startswith(("H:", "W:", "E:", "M:", "R:", "T:", "P:", "X:", "L:", "A:", "I:", "exclude:", "include:")) or status in ("excluded", "exclude", "included", "include", "confirmed"):
            yield int(value["native_id"])
    for key in ("decisions", "verdicts", "rows", "classified", "eligible_rows", "records"):
        if key in value:
            yield from record_ids(value[key])


closed = set()
seen_in_tsv = set()
for path in material.glob("t*.gz"):
    with gzip.open(path, "rt") as source:
        for line in source:
            fields = line.rstrip("\n").split("\t")
            if len(fields) < 2:
                continue
            if int(path.stem[1:]) == 69:
                if fields[1].isdigit():
                    closed.add(int(fields[1]))
                continue
            native, status = fields[:2]
            if not native.isdecimal():
                continue
            native = int(native)
            seen_in_tsv.add(native)
            if status and not status.startswith("U"):
                closed.add(native)

for path in material.glob("j*"):
    value = parse_json(path)
    closed.update(record_ids(value))
    if isinstance(value, dict) and value and all(str(k).isdecimal() for k in value):
        closed.update(map(int, value))
    if isinstance(value, dict) and value.get("platform") == "Kickstarter" and type(value.get("native_id")) is int:
        closed.add(value["native_id"])

for path in root.glob("kickstarter-publisher-web*.json"):
    closed.update(record_ids(parse_json(path)))

for path in sorted(material.glob("x*.json")):
    if path.name != "x0.json":
        closed.update(record_ids(parse_json(path)))
metadata_cutoff = parse_json(material / "x5.json")
cutoff_ids = {row["native_id"] for row in metadata_cutoff["exclude_from_all_sprint_counts"]}
known_historical_routes = set(parse_json(material / "x4.json"))
initial_web_plan = set()
for q in ("recent_warc", "extra_warc"):
    initial_web_plan.update(row[0] for row in parse_json(root / (q + ".json")))

historic = []
for path in sorted(root.glob("skip-*.gz"), key=lambda p: int(p.stem.split("-")[1])):
    for row in parse_json(path):
        historic.append((path.name, row))
        closed.update(record_ids(row))

queues = defaultdict(list)
route_ids = defaultdict(set)
for src, row in historic:
    native = row.get("native_id")
    route = row.get("route")
    if type(native) is int and route:
        route_ids[route].add(native)
    if type(native) is not int or native in closed or native in initial_web_plan or route in known_historical_routes or native in cutoff_ids:
        continue
    year = row.get("launch_year")
    if year not in range(2010, 2027) or not route or not row.get("year_anchor_epoch"):
        continue
    if not row.get("status","").startswith("U:"):
        continue
    queues[native].append((src, row))

rank = {"U:insufficient_affirmative_campaign_type": 0, "U:possible_game_or_mixed_scope": 1,
        "U:card_products_require_companion_use_review": 2, "U:short_story": 3,
        "U:story_container_unavailable": 4, "U:source_request_failed": 5}

selected = []
for native, sources in queues.items():
    years = {row["launch_year"] for _, row in sources}
    if len(years) != 1:
        continue
    candidates = sorted(sources, key=lambda source: (rank.get(source[1]["status"], 99), -source[1].get("story_chars",0)))
    src, row = candidates[0]
    route = row["route"]
    if len(route_ids[route]) != 1:
        continue
    selected.append([native, row["launch_year"], route, src, row["status"], row.get("story_chars",0)])

selected.sort(key=lambda r: (r[1] > 2018, rank.get(r[4],99), r[1], r[0]))
by_year = Counter(row[1] for row in selected)
by_reason = Counter(row[4] for row in selected)
(root / "historic-fallback-plan.json").write_text(json.dumps(selected, ensure_ascii=False, separators=(",",":"))+"\n")
print(json.dumps({"selected_unique": len(selected), "platform": "Kickstarter", "by_year": by_year, "by_reason":by_reason,
                  "seen_native_in_tsv":len(seen_in_tsv), "historical_closed_or_protected":len(closed - cutoff_ids),
                  "excluded_whole_prior_primary_route_plan_unique":len(initial_web_plan)}, ensure_ascii=False, sort_keys=True))
