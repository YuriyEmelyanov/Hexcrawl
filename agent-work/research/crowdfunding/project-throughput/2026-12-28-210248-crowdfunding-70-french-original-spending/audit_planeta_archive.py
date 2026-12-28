"""Measure campaign-specific HTML evidence in the archived Planeta sample."""
from collections import Counter
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import sys
from lxml import html

root = Path(sys.argv[1])
pilot = root / "planeta-pilot"
attempts_path = pilot / "archive-attempts.ndjson"
counts = Counter()
out = []
for record in map(json.loads, attempts_path.open()):
    if "error" in record:
        counts[record["error"]] += 1
        out.append(record)
        continue
    page = html.parse(pilot / (record["content_sha256"] + ".html"))
    canonical = page.xpath('//link[@rel="canonical"]/@href')
    descriptions = page.xpath('//meta[@property="og:description"]/@content')
    result = ("campaign_specific_metadata_requires_launch_check" if any(canonical) and any(descriptions)
              else "empty_campaign_canonical_or_description")
    counts[result] += 1
    out.append({**record, "identity_check": result, "canonical_nonempty": any(canonical),
                "description_characters": max(map(len, descriptions), default=0)})
indexes = []
routes = set()
for file in sorted((root / "planeta-index").glob("*-audit.json")):
    audit = json.loads(file.read_text())
    captures = file.with_name(file.name.replace("-audit.json", "-captures.ndjson"))
    if captures.exists():
        routes.update(row["route"] for row in map(json.loads, captures.open()))
        with captures.open("rb") as stream:
            audit["capture_stream_sha256"] = file_digest(stream, "sha256").hexdigest()
    indexes.append(audit)
archive = "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in out)
(root / "planeta-archive-attempts.ndjson.gz").write_bytes(gzip.compress(archive.encode(), mtime=0))
(root / "planeta-archive-audit.json").write_text(json.dumps({
    "candidate_route_count": len(routes), "selection_seed":333, "sample_size":len(out),
    "counts":dict(counts), "indexes":indexes, "added_known_launches":0, "added_reviewed":0
}, ensure_ascii=False, indent=2) + "\n")
print(dict(counts))
