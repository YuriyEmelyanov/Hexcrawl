"""Publish newly dated original launch rows. Keep product verification independent."""
from pathlib import Path
from urllib.parse import urlsplit
import gzip
import json
import sys
folder = Path(__file__).parent
root = Path(sys.argv[1])
archive_dir = root / "2026-12-20-212016-kickstarter-continuation-gamefound-2024-2026-native-archive-b"
prior = set()
held = set()
for filename in ("gamefound-pass-all-withheld.json.gz", "gamefound-pass-all-reviewed.json.gz"):
    with gzip.open(archive_dir / filename, "rt") as source:
        for record in json.load(source):
            if record.get("launch_year") == 2026:
                prior.add(record["native_id"])
            if record["status"] == "U:no_dated_original_crowdfunding":
                held.add(record["project"]["projectID"])
assert len(prior) == 80
for item in ("2026-12-26-164836-crowdfunding-65/gamefound-known-launch.json",
             "2026-12-26-165633-crowdfunding-65/gamefound-known-launches.json"):
    previous = json.loads((root / item).read_text())
    prior.update(r["native_id"] for r in previous.get("rows", [previous]))
assert len(prior) == 86
decisions = []
known = []
witnesses = []
formats = json.loads((folder / "format.json").read_text())
for line in (folder / "gamefound-probes.ndjson").open():
    row = json.loads(line)
    native = row["native_id"]
    if native not in held or native in prior or row.get("http_status") != 200:
        continue
    api = row["api"]
    route = urlsplit(api["projectHomeUrl"]).path.rstrip("/")
    image = urlsplit(api["projectImageUrl"]).path.split("/")
    if route != row["native_route"] or image[1:4] != ["projectimage", "projects", str(native)]:
        continue
    if api["projectType"] != 1 or not "2026-01-01" <= api["campaignStartDate"] < "2026-12-04":
        continue
    prior.add(native)
    row["native_identity_match"] = True
    witnesses.append(row)
    link = "https://gamefound.com/en" + route
    val = {"platform":"Gamefound", "native_id":native, "canonical_url":link,
           "launch_utc":api["campaignStartDate"], "title":api["projectName"],
           "scope_evidence":row["endpoint"],
           "prior_archive_status":row["archive_status"]}
    proof=formats.get(str(native))
    if proof:
        reason, published = proof
        decisions.append({**val,"status":"exclude_distinct_non_target_format",
                          "rule":reason,"creator_pitch":api["shortDescription"],
                          "format_evidence":published or row["endpoint"]})
    known.append({**val,"thematic_status":"reviewed_excluded" if proof else "withheld"})
assert len(known) == len(set(row["canonical_url"] for row in known)) == 22
assert len(decisions) == len(formats)
for name, data in [("gamefound-api-confirmations.ndjson", witnesses),
                   ("gamefound-decisions.ndjson", decisions)]:
    (folder / name).write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in data))
(folder / "gamefound-known-launches.json").write_text(json.dumps({
    "platform":"Gamefound","old_total_known":768630,"new_total_known":768630+len(known),
    "old_platform_known":935,"new_platform_known":935+len(known),
    "old_platform_2026":86,"new_platform_2026":len(prior),
    "evidence_rule":"The official non-preview API responded 200 with a dated original crowdfunding campaign. Both creator/project canonical path and thumbnail's native project key match the first-party archive. The static historical 80 plus the six later launches were checked as a disjoint set. Successful and otherwise eligible outcomes use the same launch rule.",
    "scope_source":"https://help.gamefound.com/article/425-gamefound-public-api",
    "previous_known_ref":"agent-work/research/crowdfunding/project-throughput/2026-12-26-165633-crowdfunding-65/gamefound-known-launches.json",
    "historical_native_archive_ref":"agent-work/research/crowdfunding/project-throughput/"+archive_dir.name+"/gamefound-pass-all-withheld.json.gz",
    "holds":{
        "5749":"Gothic: A Shadow's Quest is pitched as a board game with an optional GM. Need the rules of that mode and actual map-scale evidence before a definite scope judgment.",
        "8268":"Hero's Guild d10 is confirmed as a tabletop RPG. No regional hex procedure or map-generation evidence in the campaign preview."
    },
    "rows":known,
},indent=2,ensure_ascii=False)+"\n")
