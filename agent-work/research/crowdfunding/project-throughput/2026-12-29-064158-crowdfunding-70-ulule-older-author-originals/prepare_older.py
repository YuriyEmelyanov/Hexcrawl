"""Rebase preserved first-party captures from the older, disjoint Ulule cohorts."""

import gzip
import json
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit
from screen import MIXED, TARGET, norm

out = Path(__file__).parent
repo = out.parent
previous = repo / "batch86"
history = repo / "batch73"
load = lambda file: json.loads(file.read_text())
index = load(previous / "next-original-index.json")
q = {int(i): fields for i,fields in index["exact_reuse_source_receipts"].items()}
prev = set(load(previous / "prior-cohort-credits.json")) | set(load(previous / "credited-ids.json"))
exact = prev | set(load(history / "population-credit-raw.json"))
assert q.keys().isdisjoint(exact)
recent = {row["native_id"] for row in load(previous / "inventory.json")}
assert q.keys().isdisjoint(recent)
with gzip.open(history / "population-rebuilt.ndjson.gz","rt") as source:
    known = {row["native_id"]: row for line in source if (row := json.loads(line))}
quarantine = set(load(out / "review-inputs.json")["past_named_quarantine_routes"])
holds = {}
inventory = []
receipts = {}
for path in sorted({rec[0] for rec in q.values()}):
    with (repo/path).open() as source:
        for i,line in enumerate(source,1):
            row = json.loads(line)
            native = row["native_id"]
            if native not in q or q[native][:2] != [path,i]:
                continue
            assert row["body_sha256"] == q[native][2]
            assert native not in receipts
            assert row["http_status"] == 200 and not row.get("failure")
            stable = known[native]
            assert urlsplit(stable["canonical_url"]).path.strip("/").casefold() not in quarantine
            assert stable["launch_utc"][:4] != "2010"
            assert row["fields"]["description"]["paragraphs"]
            body = norm(" ".join([row["title"],row["pitch"],*row["fields"]["description"]["paragraphs"],
                *row["fields"]["description_funding"]["paragraphs"],*map(str,row["reward_titles"])]))
            holds[native] = "tabletop_game_or_mixed" if MIXED.search(body) or TARGET.search(body) else "explicit_funded_output_needs_review"
            inventory.append({**stable,"queue_position":len(inventory)+1,"archive":path,"offset":i})
            receipts[native] = row
assert set(q)==set(receipts)
def write(name,data):
    (out/name).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")

write("inventory.json",inventory)
write("open-native-ids.json",list(receipts))
write("prior-cohort-credits.json",sorted(prev))
write("inherited-holds.json",holds)
write("regional-evidence.json",[])
write("input-audit.json",{"selected_originals":len(q),"prior_exact_guard":len(exact),
    "other_current_cohort_excluded":len(recent),"source_selection_sha256":sha256((previous/"next-original-index.json").read_bytes()).hexdigest(),
    "source_cohorts":index["sources"],"all_have_source_description":True})
(out/"captures-snapshot.ndjson").write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in receipts.values()))
(out/"manual.tsv").touch()
