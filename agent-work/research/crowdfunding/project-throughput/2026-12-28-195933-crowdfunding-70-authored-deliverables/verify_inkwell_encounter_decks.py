"""Reconcile the 2012 campaign's exact distinction between mixed total and specified tiers."""
from datetime import datetime, timezone
from hashlib import sha256
import gzip
import json
from pathlib import Path
import sys

from lxml import html
from recover_bulk_captures import original_project

local = Path(sys.argv[1])
raw = (local / "sources/inkwell.html").read_bytes()
page = html.fromstring(raw, parser=html.HTMLParser(encoding="utf-8"))
project, witness = original_project(raw, page)
url = "https://www.kickstarter.com/projects/inkwellideas/creature-and-encounter-rpg-card-decks"
assert page.xpath('//link[@rel="canonical"]/@href') == [url]
assert project["urls"]["web"]["project"] == url and project["id"] == 595583595
assert project["state"] == "successful" and project["backers_count"] == 237
launched = datetime.fromtimestamp(project["launched_at"], timezone.utc)
rewards = {r["id"]: r for r in project["rewards"]}
tiers = []
for tier_id, text, count in (
    (1235846, "PDF of all the encounter cards", 5),
    (1209135, "Get the encounter deck", 72),
):
    row = rewards[tier_id]
    assert text in row["description"] and row["backers_count"] == count
    tiers.append({"reward_id": tier_id, "scope_locator": text, "backers_count": count})
with gzip.open(local / "prior-replay-cache.json.gz", "rt") as source:
    replay = json.load(source)
key = ["Kickstarter", project["id"]]
assert key in replay["native_keys"] and str(key[1]) in replay["named_population"][str(launched.year)]
evidence = {
    "title": project["name"],
    "campaign": {
        "platform": "Kickstarter", "native_id": project["id"], "launch_utc": launched.isoformat(),
        "canonical_url": url, "gross_sponsorships": 237, "capture_sha256": sha256(raw).hexdigest(),
        "identity_witness": witness, "coverage_credit": 0,
    },
    "scope": {
        "released_product": "Inkwell Ideas reports that the first two encounter decks were shipped and sold in September 2013.",
        "fill": "Choose a mini-adventure card fitting the hex's environment, then draw additional cards for a map, trap, twist, or treasure. The creator explicitly presents this as a method of stocking a hexcrawl.",
        "attribution": "System-neutral filling tool. Multiple supported systems do not establish the uptake of a particular RPG. Ready regional map and regional geometry creation are unverified.",
    },
    "pledge_evidence": {
        "tiers_explicitly_including_an_encounter_deck": tiers,
        "distinct_tier_lower_bound": sum(tier["backers_count"] for tier in tiers),
        "other_purchases": "The original mix includes creature decks, stock art, DungeonMorph and optional deck selection. The number of other relevant selections and add-ons is unknown.",
        "unit": "Gross recorded pledges in the original campaign. The incentive lower bound is not additional to the 237 campaign total.",
    },
    "sources": [
        {"url": url, "locator": "Original campaign total, title and launch dates"},
        {"url": url + "/rewards", "locator": "FRUGAL GM and PRINT-IT-YOURSELF GM, exact reward IDs in original platform metadata"},
        {"url": "https://inkwellideas.com/2013/01/creature-encounter-card-decks-project-expands/", "locator": "Publisher campaign announcement, Encounter Card Decks"},
        {"url": "https://inkwellideas.com/2013/09/creature-knowledge-check-cards-mini-adventure-cards-now-available/", "locator": "Publisher release, Encounter Decks use and delivery"},
    ],
    "ranking_handling": "Carry qualified fill evidence to the v8 checkpoint, with no RPG-specific attribution or aggregate duplicate.",
}
(local / "inkwell-encounter-decks-evidence.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n")
