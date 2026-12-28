"""Record manually reviewed budget candidates and separately supported original cases."""
from collections import Counter
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

out = Path(sys.argv[1])
screened = json.loads((out/"ulule-budget-screen-audit.json").read_text())
cases = json.loads((out/"ulule-primary-case-review.json").read_text())["items"]
reviewed = set(map(int, '''
28674 78318 191254 231537 4913 5738 8778 10313 13716 14396 15096 20574 27490
28002 29205 32232 32269 38518 40459 41833 42694 44836 45676 50579 52565 67464
71336 88291 96800 97153 99703 105485 106784 119258 122112 126883 128630 128635
141055 149721 163971 173131 26717 9658 50234 45757
'''.split()))
held = {32593:"Verified perfume project. Leave open until the relationship to the earlier offer indicated in the current title is clear."}
offered = [json.loads(line) for line in (out/"ulule-budget-candidates.ndjson").open()]
assert {r["native_id"] for r in offered} == reviewed | held.keys()
decisions = [r for r in offered if r["native_id"] in reviewed]
decisions.extend(case for case in cases.values() if case["status"]=="excluded_verified_original_funded_offer")
rows = set()
with (out/"ulule-original-budget-items-decisions.ndjson").open("w") as stream:
    for row in decisions:
        url = urlsplit(row["canonical_url"])
        assert url.hostname in ("www.ulule.com","fr.ulule.com","ulule.com") and not (
            url.query or url.fragment or url.username or url.password)
        assert row["platform"]=="Ulule" and row["native_id"] not in rows
        rows.add(row["native_id"])
        print(json.dumps(row,ensure_ascii=False), file=stream)
audit = {
 "screened_original_native_ids":screened["unreviewed_original_ids"],
 "original_scope_or_identity_holds":screened["conflicts_or_mixed_scope"],
 "screen_candidates":len(offered),"accepted_screen_candidates":len(reviewed),
 "additional_creator_case_ids":[int(k) for k,v in cases.items() if v["status"]=="excluded_verified_original_funded_offer"],
 "classified_before_global_replay":len(decisions),"rules":dict(Counter(r["rule"] for r in decisions)),
 "extra_holds":held,
 "alias_checks":{
     "5738":"English-language link is the exact same Ulule route; counted once.",
     "27490,38518":"The campaign text explicitly separates the August–September 2015 excavation season and September 2016, citing the successful preceding campaign.",
     "191254,231537":"Different dated launch records and separately identified issue 4 and issue 5 of the journal.",
     "32232":"The sponsor describes the new school project as work in the new year, after the completed prior year’s sanitary construction.",
 },
 "predecessor_source_manifest":"agent-work/research/crowdfunding/project-throughput/2026-12-27-224331-crowdfunding-70-ulule-uses/inputs.json",
 "native_replay_audit":"replay-audit.json",
}
(out/"ulule-budget-acceptance.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit["classified_before_global_replay"])
