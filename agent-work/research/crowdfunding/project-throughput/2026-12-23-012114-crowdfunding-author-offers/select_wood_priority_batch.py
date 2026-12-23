"""Select unseen Wood archive pitches for human review, preserving the raw source locator."""
from collections import Counter
import json
from pathlib import Path
import sys

root = Path(__file__).parent
number, output = sys.argv[1:]
known = set(json.loads((root / "0056-this-run-native-keys.json").read_text()))
for source in root.glob("r6-master-*.json"):
    if source.name == output or any(fragment in source.name for fragment in
                                    ("thematic", "all-ranked", "identity", "inventory")):
        continue
    known.update(entry["native_id"] for entry in json.loads(source.read_text()))

corpus = json.loads((root / "r6-master-all-ranked.json").read_text())
counts = Counter()
batch = []
for record in corpus:
    topic = record["topic"]
    if record["source_enrichment"] and record["native_id"] not in known and counts[topic] < int(number):
        batch.append(record)
        counts[topic] += 1
(root / output).write_text(json.dumps(batch, ensure_ascii=False))
print(len(batch), dict(counts))
