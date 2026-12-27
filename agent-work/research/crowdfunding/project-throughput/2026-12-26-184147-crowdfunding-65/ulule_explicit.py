"""Find creator pitches specifying a complete medium or a real-world purpose."""
import json
from pathlib import Path
import re
import sys

rule_set = []
with Path(sys.argv[1]).open() as rules:
    for line in rules:
        kind, pattern = line.rstrip("\n").split("\t")
        rule_set.append((kind, re.compile(pattern, re.I)))
blocked = {int(json.loads(line)["native_id"]) for path in sys.argv[2:] for line in Path(path).open()}
for line in sys.stdin:
    row = json.loads(line)
    if row["native_id"] in blocked:
        continue
    hits = {kind: match.group() for kind, pattern in rule_set
            if (match := pattern.search(row["pitch"]))}
    if len(hits) == 1:
        kind, excerpt = hits.popitem()
        print(json.dumps({**row, "rule": kind, "explicit_source_phrase": excerpt}, ensure_ascii=False))
