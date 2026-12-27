import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import parse_qs, urlencode, urlsplit


parser = argparse.ArgumentParser()
parser.add_argument("cache", type=Path)
parser.add_argument("registry", type=Path)
parser.add_argument("--known", type=Path)
parser.add_argument("--out", type=Path)
parser.add_argument("--fetch-trees", type=int, default=0)
args = parser.parse_args()
docs = json.loads(args.registry.read_text())
patterns = []
for entry in docs["entries"]:
    names = {entry["name"], *entry.get("aliases", [])}
    short_name = re.sub(r"\s+\([^()]+\)$", "", entry["name"])
    if short_name.casefold() not in {"hexploration", "hexcrawl", "hex map", "hex map maker", "hex map generator", "map maker"}:
        names.add(short_name)
    if entry["id"] == "foundry-vtt":
        names.add("Foundry VTT")
    if entry["id"] == "heroes-of-might-and-magic-iii-map-editor":
        names.update({"H3Unleashed", "Unleashed MapEditor"})
    url = urlsplit(entry.get("url") or "")
    host = (url.hostname or "").removeprefix("www.")
    if host == "play.google.com":
        names.update(parse_qs(url.query).get("id", []))
    elif host == "docs.google.com":
        project = re.match(r"/[^/]+/d/[^/]+", url.path)
        if project:
            names.add(host + project[0])
    elif host in {"github.com", "store.steampowered.com", "foundryvtt.com", "apps.apple.com", "reddit.com", "itch.io"}:
        if url.path.rstrip("/"):
            names.add(host + url.path.rstrip("/"))
        if entry["id"] == "foundry-vtt":
            names.add(host)
    elif host:
        names.add(host)
    escaped = [re.escape(v) for v in sorted((v for v in names if isinstance(v, str) and v.strip()), key=len, reverse=True)]
    patterns.append((entry["id"], tuple(v.casefold() for v in names if isinstance(v, str) and v.strip()),
        re.compile(r"(?<!\w)(?:" + "|".join(escaped) + r")(?!\w)", re.I)))
patterns.append(("hexcrawl-ru", ("hexcrawl.ru",), re.compile(r"(?<!\w)(?:app\.)?hexcrawl\.ru(?!\w)", re.I)))
theme = re.compile(r"\b(?:hex(?:es|ploration|[ -]?(?:crawl(?:ing)?|map(?:s|ping)?|grid))?|regional maps?|overland maps?|wilderness maps?|Stolen Lands|Lost Mammoth Valley|Harrow Court)\b", re.I)
map_context = re.compile(r"\b(?:map(?:s|ping|maker)?|tiles?|terrain|biome|cartograph\w*)\b", re.I)
start = int(datetime(2025,11,1,tzinfo=timezone.utc).timestamp())
end = int(datetime(2026,11,1,tzinfo=timezone.utc).timestamp())


def utc(ts):
    return datetime.fromtimestamp(ts, timezone.utc).isoformat().replace("+00:00", "Z")


def match(record, fields):
    payload = " ".join(str(record.get(key) or "") for key in fields)
    folded = payload.casefold()
    matched = [key for key, names, pattern in patterns if any(name in folded for name in names) and pattern.search(payload)]
    return bool(theme.search(payload)), matched, bool(map_context.search(payload))


months = {}
posts = {}
screened = Counter()
matched = Counter()
picks = {}
for path in sorted(args.cache.glob("????-??.ndjson")):
    month = months[path.stem] = {"pages": [], "errors": []}
    for line in path.read_text().splitlines():
        page = json.loads(line)
        month["pages"].append(dict(
            after_utc=utc(page["after"]), before_utc=utc(page["before"]), complete=page["complete"],
            next_after_utc=utc(page["next_after"]), new_rows=len(page["rows"]),
            ids_sha256=hashlib.sha256("\n".join(sorted(row["id"] for row in page["rows"])).encode()).hexdigest(),
            resumption_overlap_ids=sorted(row["id"] for row in page["rows"] if row["created_utc"] == page["next_after"] + 1),
        ))
        for row in page["rows"]:
            if row["id"] in posts:
                continue
            posts[row["id"]] = row
            topical, tools, maps = match(row, ("title", "selftext", "url"))
            screened.update(tools)
            matched.update(["thematic"] if topical else [])
            matched.update(["registry"] if tools else [])
            if topical or (maps and tools) or "hexcrawl-ru" in tools:
                picks[row["id"]] = dict(row, thematic=topical, tools=tools)
    log = path.with_name(path.stem + "-coverage.ndjson")
    if log.exists():
        month["errors"] = [json.loads(line) for line in log.read_text().splitlines()]
if args.known:
    for row in json.loads(args.known.read_text())["records"]:
        if row["disposition"] not in {"out_of_scope", "history_only"}:
            picks.setdefault(row["id"], dict(row, thematic=True, tools=[]))


def walk_tree(x, rows, omitted):
    if isinstance(x, list):
        for child in x:
            walk_tree(child, rows, omitted)
    if isinstance(x, dict):
        if x.get("kind") == "more":
            omitted.update(x.get("data", {}).get("children") or [])
        if x.get("kind") == "t1":
            row = x["data"]
            rows[row["id"]] = row
        for child in x.values():
            if isinstance(child, (list, dict)):
                walk_tree(child, rows, omitted)


def load_tree(post_id, fetch):
    path = args.cache / f"tree-{post_id}.json"
    if not path.exists() and fetch:
        params = urlencode(dict(link_id="t3_"+post_id, limit=9999, start_breadth=999, start_depth=99))
        response = subprocess.run([
            "curl","-sS","--max-time","18","-w","\n%{http_code}",
            "https://arctic-shift.photon-reddit.com/api/comments/tree?"+params
        ], text=True, capture_output=True, encoding="utf-8", errors="replace")
        body, _, status = response.stdout.rpartition("\n")
        if response.returncode == 0 and status == "200":
            path.write_text(body)
        else:
            error = response.stderr.strip() or body[:255]
            (args.cache / f"tree-{post_id}-error.json").write_text(json.dumps({"http":status,"error":error}))
            return status == "429"
    return False


targeted = sorted(picks.values(), key=lambda r: (
    not bool(re.search(r"hex.{0,2}map|hex.{0,2}crawl|hexploration|Lost Mammoth Valley|Harrow Court|regional map", r.get("title",""), re.I)),
    not (r["thematic"] and bool(r["tools"])),
    r.get("disposition", "") == "needs_tool",
    r["created_utc"]
))
for path in sorted(args.cache.glob("tree-*.json")):
    post_id = path.stem.removeprefix("tree-")
    if not post_id.endswith("-error") and post_id not in picks:
        targeted.append(dict(id=post_id, author=posts.get(post_id, {}).get("author")))
remaining = args.fetch_trees
tree_coverage = []
comments = []
for parent in targeted:
    pid = parent["id"]
    exists = (args.cache / f"tree-{pid}.json").exists()
    if remaining and not exists and (parent.get("num_comments", 1) or 0) > 0:
        remaining -= 1
        if load_tree(pid, True):
            remaining = 0
    path = args.cache / f"tree-{pid}.json"
    if not path.exists():
        continue
    rows = {}
    omitted = set()
    walk_tree(json.loads(path.read_text()), rows, omitted)
    in_period = [r for r in rows.values() if start <= r["created_utc"] < end]
    tree_coverage.append(dict(post_id=pid, returned=len(rows), in_period=len(in_period), collapsed_ids=sorted(omitted-rows.keys())))
    for row in in_period:
        topic, tools, maps = match(row, ("body",))
        if (tools or topic or (maps and row["author"]==parent.get("author"))) and row["author"]!="AutoModerator":
            comments.append(dict(id=row["id"], post_id=pid, parent_id=row.get("parent_id"), author=row.get("author"),
                published_utc=utc(row["created_utc"]), body=row.get("body",""), tools=tools, thematic=topic))


out = dict(months=months, screened_posts=len(posts), post_matches=dict(matched),
    registry_terms_matched=dict(screened), posts=list(picks.values()), trees=tree_coverage, comments=comments)
if args.out:
    args.out.write_text(json.dumps(out, ensure_ascii=False, indent=2)+"\n")
else:
    print(json.dumps(out, ensure_ascii=False))
