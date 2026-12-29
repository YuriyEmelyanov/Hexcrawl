"""Cross-check this kickoff's Kickstarter credit against the persisted archive and checkpoints."""
from collections import Counter
import json
from hashlib import sha256
from pathlib import Path

root = Path(__file__).parent
repo = root.parent
load = lambda path: json.loads(path.read_text())
paths = [
    repo/"batch70/credit-exclusion-with-current.json",
    repo/"batch94/credited-ids.json",
    repo/"batch96/credited-ids.json",
    repo/"batch101/credited-ids.json",
    repo/"batch104/credited-ids.json",
    root/"supplemental-exclusion-ids.json",
]
prior = set().union(*(set(load(path)) for path in paths))
known = set(load(repo/"batch70/observed-base-set.json"))
initial = load(root/"input-cursor.json")
assert initial==load(repo/"batch114/next-native-ids.json")
remaining = load(root/"next-native-ids.json")
rows = [json.loads(line) for path in sorted(root.glob("decisions-*.ndjson")) for line in path.read_text().splitlines()]
credit = [r["native_id"] for r in rows]
unique = set(credit)
assert len(unique)==len(credit) and unique==set(load(root/"credited-ids.json"))
assert {r[0] for r in initial}==unique | {r[0] for r in remaining}
assert len(initial)==len(unique)+len(remaining)
assert not unique & prior
assert unique <= known
assert all(r["platform"]=="Kickstarter" and r["first_party_sources"] and r["scope_proof"] for r in rows)
before, denominator = 546073, 781567
after = before+len(credit)
audit = {
    "previous_reviewed":before,"known_launches":denominator,"new_reviewed":len(credit),
    "next_reviewed":after,"prior_kickstarter_credit_overlap":0,"not_in_known_archive":0,
    "decision_counts":dict(Counter(r["verdict"] for r in rows)),
    "strict_target_reached":10*after>=7*denominator,
    "historical_inputs":{
        str(path.relative_to(repo)):sha256(path.read_bytes()).hexdigest() for path in
        [*paths,repo/"batch70/observed-base-set.json",repo/"batch114/next-native-ids.json"]
    },
}
(root/"launch-union-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit)
