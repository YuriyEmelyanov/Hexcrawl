"""Reapply the creator-format classifier only to still open native snapshot rows."""
import json
from pathlib import Path
from collections import Counter
import re
import review_csv
import review_direct_creator_formats as direct
import review_new_native_snapshots as n

folder = n.ROOT.parent / "0924-bulk"
sources = {**n.SOURCES, **json.loads((folder/"weekly-sources.json").read_text())}
known, routes = n.load_registry([folder / "active-run-closed.json"])
known.update(row["native_id"] for row in json.loads(
    (n.ROOT.parent/"run1123-direct.json").read_text())["rows"])
review_csv.exclusion = direct.exclusion
all_rows = {}
pending = set()
inventory = {}
audit = {}
for src, url in sources.items():
    pattern = re.compile(rf"{src}-(\d+)-(\d+)\.csv")
    chunks = sorted((tuple(map(int, pattern.fullmatch(path.name).groups())), path)
                    for path in folder.glob(src+"-*.csv") if pattern.fullmatch(path.name))
    if not chunks or chunks[0][0][0] != 1:
        continue
    original = list(n.parse_segments(chunks, 1, chunks[-1][0][1]))
    reviews, remains, omitted = review_csv.publication_rows(url, original, known, routes)
    inventory[src] = dict(rows=len(original), source=url, new=len(reviews), omitted=omitted)
    pending.update(row["native_id"] for row in remains)
    pitch = {row[0]:row[3] for row in original}
    for row in reviews:
        if row["native_id"] not in all_rows:
            all_rows[row["native_id"]] = row
            audit[row["native_id"]] = pitch[row["native_id"]]
    known.update(row["native_id"] for row in reviews)
result = dict(rows=list(all_rows.values()), original_pitches=audit,
              remaining_unique=len(pending - all_rows.keys()), inventory=inventory)
(n.ROOT.parent/"run1123-direct-native.json").write_text(json.dumps(result,ensure_ascii=False))
print(len(all_rows), result["remaining_unique"], [(src, v["new"]) for src,v in inventory.items()])
