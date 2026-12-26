"""Profile more specific campaign categories with independent creator-text evidence."""
from collections import Counter
import csv
import gzip
import io
import json
from pathlib import Path
import sys
import zipfile

archive, inventory, output = map(Path, sys.argv[1:4])
pending = {}
with gzip.open(inventory,"rt") as source:
    for line in source:
        row = json.loads(line)
        pending[row["native_id"]] = row
counters = Counter()
with zipfile.ZipFile(archive) as source, source.open(source.namelist()[0]) as member, gzip.open(output,"wt") as file:
    for entry in csv.DictReader(io.TextIOWrapper(member,encoding="utf-8-sig")):
        if not entry["id"].isdigit():
            continue
        row = pending.pop(int(entry["id"]),None)
        if row is None:
            continue
        row["subcategory"], row["profile_name"], row["profile_blurb"] = (entry["category_name"],entry["profile_name"],entry["profile_blurb"])
        counters[(row["category"],row["subcategory"])] += 1
        print(json.dumps(row,ensure_ascii=False),file=file)
print(json.dumps([[parent,child,value] for (parent,child),value in counters.most_common()],ensure_ascii=False))
