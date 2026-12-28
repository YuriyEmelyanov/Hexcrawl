"""Find creator ID/slug pairs attested by saved originals before requesting WARC bodies."""
import csv
import gzip
from collections import Counter, defaultdict
from datetime import datetime, timezone
from hashlib import file_digest
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

from recover_bulk_captures import safe_route


def input_records(path):
    if path.suffix == ".csv":
        csv.field_size_limit(20_000_000)
        with path.open(newline="") as stream:
            for row in csv.DictReader(stream):
                # The saved Riley mirror stores dictionaries as single-quoted strings.
                import ast
                for field in ("creator", "urls"):
                    text = row.get(field) or ""
                    try:
                        row[field] = json.loads(text)
                    except (TypeError, ValueError):
                        try:
                            row[field] = ast.literal_eval(text)
                        except (SyntaxError, ValueError):
                            row[field] = None
                yield row
    elif path.suffix == ".gz":
        with gzip.open(path, "rt") as stream:
            for line in stream:
                raw = json.loads(line)
                data = raw.get("data") or raw
                yield from data.get("projects") or (data,)
    else:
        with path.open() as stream:
            yield from map(json.loads, stream)


def valid_pairs(row):
    native = row.get("id") or row.get("native_id")
    launch = row.get("launched_at") or row.get("launch_utc")
    if not str(native).isdigit() or not launch:
        return None
    if str(launch).isdigit():
        year = datetime.fromtimestamp(int(launch), tz=timezone.utc).year
    else:
        year = int(str(launch)[:4]) if str(launch)[:4].isdigit() else 0
    if not 2010 <= year <= 2026:
        return None
    urls = row.get("urls") or {}
    canonical = safe_route(row.get("canonical_url") or (urls.get("web") or {}).get("project") or "")
    if not canonical:
        return None
    routes = {canonical: "exact_platform_route"}
    account = row.get("creator") or {}
    if not isinstance(account, dict):
        return None
    creator = str(account.get("id") or "")
    profile = (account.get("urls") or {}).get("web") or {}
    handle = (account.get("slug") or "").casefold()
    if not handle and profile.get("user"):
        path = urlsplit(profile["user"]).path.strip("/").split("/")
        if len(path) == 2 and path[0] == "profile":
            handle = path[1].casefold()
    _, _, canonical_author, slug = canonical.split("/")
    if creator.isdigit() and (canonical_author == creator or canonical_author == handle):
        for value in (creator, handle):
            if value and value != canonical_author and "/" not in value:
                routes[f"/projects/{value}/{slug}"] = "creator_native_id_and_route_slug"
    return int(native), str(year), routes


def main(local, *sources):
    root = local / "compare-untouched"
    with gzip.open(local/"prior-replay-cache.json.gz", "rt") as source:
        cache = json.load(source)
    with gzip.open(local/"legacy-credited-native.json.gz", "rt") as source:
        closed = set(map(int, json.load(source)))
    closed.update(int(n) for platform, n in cache["native_keys"] if platform == "Kickstarter")
    census = {y:set(values) for y, values in cache["named_population"].items()}
    targets = set()
    for path in (local/"overlap-cursor.ndjson", root/"overlap-cursor.ndjson"):
        if path.exists():
            targets.update(d["route"] for d in map(json.loads, path.open()))
    observations = defaultdict(dict)
    files = {}
    for path in sources:
        totals = Counter()
        for position, row in enumerate(input_records(path), 1):
            totals["records"] += 1
            if match := valid_pairs(row):
                native, year, routes = match
                for route, witness in routes.items():
                    if route in targets:
                        totals[witness] += 1
                        key = (native, year)
                        old = observations[route].get(key)
                        if old is None or old["witness"] != "exact_platform_route":
                            observations[route][key] = {"witness":witness, "row":position, "input":path.name}
        with path.open("rb") as source:
            files[str(path)] = {"archive_sha256":file_digest(source,"sha256").hexdigest(), **totals}
    matched = {}
    counts = Counter()
    for route, identities in observations.items():
        if len(identities) != 1:
            matched[route] = {"status":"native_route_conflict","native_ids":sorted({n for n, _ in identities})}
        else:
            (native, year), proof = next(iter(identities.items()))
            status = "already_credited" if native in closed else "identified_open" if str(native) in census.get(year,set()) else "identified_population_unverified"
            matched[route] = {"status":status,"native_id":native,"launch_year":year, **proof}
        counts[matched[route]["status"]] += 1
    pending = root/"stock-route-crosswalk.tmp"
    pending.write_text(json.dumps(matched,ensure_ascii=False,separators=(",",":"))+"\n")
    audit = {"source_candidates":len(targets), "sources":files, "outcomes":counts}
    (root/"primary-stock-route-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    pending.replace(root/"stock-route-crosswalk.json")
    print({"outcomes":dict(counts), "comparable_routes":len(targets)}, flush=True)


if __name__ == "__main__":
    main(*map(Path,sys.argv[1:]))
