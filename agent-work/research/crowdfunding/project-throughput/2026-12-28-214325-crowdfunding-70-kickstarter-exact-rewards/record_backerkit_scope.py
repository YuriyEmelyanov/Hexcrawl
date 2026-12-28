"""Replay exact campaign and reward witnesses for the previously open Holiday Market roster."""

from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

from parse_backerkit_public_blocks import main

root, roster = map(Path, sys.argv[1:])
captures = main(root)
records = {row["native_id"]: row for row in map(json.loads, roster.open())}
assert len(records) == 29
decisions = []
holds = []
judgments = json.loads((root / "backerkit-holiday-judgments.json").read_text())

for native, record in records.items():
    url = record["canonical_url"]
    assert url == "https://www.backerkit.com" + native
    receipts = []
    judgment = judgments.get(native)
    if judgment:
        for suffix, terms in judgment["checks"].items():
            locator = url + suffix
            document = captures.get(locator, "")
            lines = document.splitlines()
            located = []
            for term in terms:
                found = next((line for line in lines if re.match(r"^L\d+:", line)
                              and term.casefold() in line.casefold()), None)
                if found is None:
                    print(f"{record['title']} missing witness {term!r}", file=sys.stderr)
                else:
                    located.append(found.partition(":")[0])
            if len(located) == len(terms):
                receipts.append({"source_url":locator, "locators":located,
                                 "capture_sha256":sha256(document.encode()).hexdigest()})
        if len(receipts) == len(judgment["checks"]):
            decided = {key:value for key,value in record.items() if key not in {"status", "reason"}}
            decisions.append({**decided, "source_url":receipts[0]["source_url"], "source_receipts":receipts,
                              "verdict":judgment["verdict"], "scope_evidence":judgment["basis"],
                              "rule":"official_bounded_offer_or_verified_regional_rule"})
            continue
    holds.append({**record, "official_pages_returned":sorted(x for x in captures if x.startswith(url)),
                  "reason":judgment.get("hold_reason","Mixed product range or incomplete evidence. Need full offer or rule evidence.") if judgment else "Mixed product range or incomplete evidence. Need full offer or rule evidence."})

def ndjson(rows):
    return "".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows)

(root/"backerkit-holiday-original-decisions.ndjson").write_text(ndjson(decisions))
(root/"backerkit-holiday-open-00000.ndjson.gz").write_bytes(gzip.compress(ndjson(holds).encode(),mtime=0))
audit = {"roster_ref":"agent-work/research/crowdfunding/project-throughput/2026-12-28-195111-crowdfunding-70-resolved-archive-and-backerkit/backerkit-holiday-open-00000.ndjson.gz",
         "checked_native_campaigns":len(records), "resolved_prior_to_final_replay":len(decisions), "held":len(holds),
         "official_documents_with_campaign_exact_url":sum(sum(url in captures for url in (row["canonical_url"],row["canonical_url"]+"/pledge_levels",row["canonical_url"]+"/add_ons_index")) for row in records.values()),
         "verdicts":dict(Counter(row["verdict"] for row in decisions)),
         "repeat_policy":"Use platform and native campaign path. Never count the event aggregate as a project. No estimates from remaining reward stock."}
(root/"backerkit-holiday-scope-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(json.dumps(audit))
