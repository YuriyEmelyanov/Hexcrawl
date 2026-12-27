"""Reconcile official event roster offers against prior BackerKit native decisions."""
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

import reconcile

def native_id(value):
    match = re.match(r"^/(?:c/)?projects/([a-z0-9_-]+)/([a-z0-9_-]+)(?:/|$)", urlsplit(value).path.casefold())
    return f"/c/projects/{match[1]}/{match[2]}" if match else None

repo, checkpoint, directory = map(Path, sys.argv[1:])
_, reviewed = reconcile.replay(repo, checkpoint)
historical = repo / "agent-work/research/crowdfunding/project-throughput/2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
old = {native_id(str(nid)) for platform, nid in reviewed if platform == "BackerKit"}
for part in reconcile.read(historical)["parts"]:
    old.update(native_id(nid) for nid in reconcile.read(repo / part["ref"]).get("BackerKit", []))

seen = set()
with (directory / "pintopia-fetch.ndjson").open() as source:
    for line in source:
        row = json.loads(line)
        key = native_id(row.get("source_url", ""))
        if not key or key in seen:
            continue
        seen.add(key)
        if key in old:
            continue
        tokens = [re.fullmatch(r"([$€£])([0-9][0-9,]*)", row.get(field, "")) for field in ("raised", "goal")]
        if not all(tokens) or tokens[0][1] != tokens[1][1] or int(tokens[0][2].replace(",", "")) < int(tokens[1][2].replace(",", "")) or not row.get("count"):
            continue
        print(json.dumps(dict(row, native_id=key), ensure_ascii=False))
