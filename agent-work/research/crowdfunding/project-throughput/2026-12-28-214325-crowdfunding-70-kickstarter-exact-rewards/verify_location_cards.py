"""Reproduce the original campaign identity, clear Rural tiers and regional fill witness."""
from datetime import datetime, timezone
from hashlib import sha256
import gzip
import json
from pathlib import Path
import sys

from lxml import html
from recover_bulk_captures import original_project
from screen_bulk_originals import evidence

folder = Path(sys.argv[1])
raw = (folder / "sources/location-cards.html").read_bytes()
native = 1606693432
url = "https://www.kickstarter.com/projects/stec/location-cards-a-deck-of-54-fantastic-locales"
page = html.fromstring(raw, parser=html.HTMLParser(encoding="utf-8"))
project, witness = original_project(raw, page)
assert project["id"] == native and project["backers_count"] == 388
assert page.xpath('//link[@rel="canonical"]/@href') == [url]
assert project["urls"]["web"]["project"] == url and project["state"] == "successful"
launched = datetime.fromtimestamp(project["launched_at"], timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
original = None
for path in sorted(folder.glob("original-warcs-*.ndjson")):
    with path.open() as stream:
        for line in stream:
            if not line.endswith("\n"):
                continue
            row = json.loads(line)
            if row.get("native_id") == native and row.get("launch_utc") == launched:
                if all(token in row.get("story", "").casefold() for token in ("hexcrawling", "wilderness", "combine their traits")):
                    original = row
assert original is not None
assert original["canonical_url"] == "https://www.kickstarter.com/projects/703093372/location-cards-a-deck-of-54-fantastic-locales"
historical = {str(n) for n in json.load(gzip.open(folder / "legacy-credited-native.json.gz", "rt"))}
assert str(native) in historical
rewards = {r["id"]: r for r in project["rewards"]}
tiers = []
for tier_id, text, count in (
    (2140929, "one Rural Deck", 127),
    (2140930, "Rural Locations", 109),
):
    row = rewards[tier_id]
    assert text in row["description"] and row["backers_count"] == count
    tiers.append({"reward_id": tier_id, "scope_locator": text, "backers_count": count})
result = {
    "title": project["name"], "native_id": native, "platform": "Kickstarter",
    "launch_utc": launched, "canonical_url": url, "gross_sponsorships": 388,
    "verified_original_route_alias": original["canonical_url"],
    "current_capture_sha256": sha256(raw).hexdigest(), "identity_witness": witness,
    "archive_provenance": evidence(original),
    "scope": {
        "regional_fill": "Draw a ready-made wilderness location, or draw five cards and combine the features: structure, inhabitants, treasure, dangers and a secret. The creator explicitly recommends the cards for hexcrawling.",
        "release": "The creator's June 2015 FAQ for the later box set identifies the Rural, Urban and Epic Location decks as pre-existing products.",
        "attribution": "System-neutral filling tool. Ready regional map, new hex geometry and allocation to any single RPG are unverified.",
    },
    "pledge_evidence": {
        "specified_rural_tiers": tiers,
        "distinct_tier_lower_bound": sum(row["backers_count"] for row in tiers),
        "other_pledges": "Some tiers specify a number of decks without which ones. Choices, add-ons and PDF variants are not inferred.",
    },
    "sources": [
        {"url": url, "locator": "Original campaign metadata and total; archived creator story source is in archive_provenance."},
        {"url": url + "/rewards", "locator": "The Three Gates and The Four Winds, exact reward IDs in native metadata."},
        {"url": "https://rpg-concept-cards-creatures-treasures-and-a-9-deck.backerkit.com/faq", "locator": "Creator FAQ dated 2015-06-17, existing versus new decks for the later box set."},
    ],
    "coverage_credit": 0,
    "v8_handling": "Carry qualified fill evidence. Keep the 2013 campaign separate from later catalogue points, and do not duplicate either by creator route alias.",
}
(folder / "location-cards-evidence.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
