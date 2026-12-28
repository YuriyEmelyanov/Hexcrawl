"""Reconcile publisher evidence to each exact launch and preserve uncertainty about release."""
from datetime import datetime, timezone
from hashlib import sha256
import gzip
import json
from pathlib import Path
import sys

from lxml import html
from recover_bulk_captures import original_project

local = Path(sys.argv[1])
cache = json.load(gzip.open(local / "prior-replay-cache.json.gz", "rt"))
prior = {str(n) for p,n in cache["native_keys"] if p=="Kickstarter"}
prior.update(map(str,json.load(gzip.open(local/"legacy-credited-native.json.gz","rt"))))


def json_file(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def identity(filename, url, native, gross, date, is_known):
    raw = (local / "sources" / filename).read_bytes()
    page = html.fromstring(raw, parser=html.HTMLParser(encoding="utf-8"))
    project, witness = original_project(raw, page)
    assert project["id"] == native and project["backers_count"] == gross
    assert page.xpath('//link[@rel="canonical"]/@href') == [url]
    assert project["urls"]["web"]["project"] == url and project["state"] == "successful"
    launched = datetime.fromtimestamp(project["launched_at"], timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    assert launched[:10] == date
    assert str(native) not in prior
    assert not any(p == "Kickstarter" and locator.rstrip("/") == url for p, locator in cache["routes"])
    known_hits = [year for year, values in cache["named_population"].items() if str(native) in values]
    assert known_hits == ([date[:4]] if is_known else [])
    return {
        "platform":"Kickstarter", "native_id":native, "canonical_url":url, "source_url":url,
        "title":project["name"], "launch_utc":launched, "outcome_as_reported":project["state"],
        "gross_sponsorships":gross, "source_sha256":sha256(raw).hexdigest(),
        "native_id_and_date_witness":witness,
    }, project


cloud_url = "https://www.kickstarter.com/projects/cjleung/cloudbreaker-alliance"
cloud, _ = identity("cloudbreaker-alliance.html", cloud_url, 1791431065, 968, "2023-08-01", True)
cloud_proof = {
    "campaign": cloud,
    "status": "released_core_with_public_campaign_alpha",
    "evidence": {
        "alpha_playtest": "The publisher's separate 16-page Hex Exploration v0.30 PDF defines a 10 km hex, a four-hour period with time and action phases, and move/investigate/interact operations on the hex map. See PDF pp. 1–5, sections Hex Map and Objects and Periods and Phases. Two rough player maps accompany it.",
        "ready_scope": "A playable regional alpha is publicly available. The final regional campaign and inclusion of these exact hex rules in the released core remain unverified. The alpha itself distinguishes its procedure from core chapter 8 travel.",
        "fill_create": "The rule identifies terrain, hazards, facilities, points of interest, NPCs, situations and missions. It describes a random-situation table as planned and optional. It does not establish a released random regional geometry or hex stocking generator.",
        "variant_totals": "968 original Kickstarter gross sponsorships. BackerKit's later preorder view displays 1,036 and a larger funding total for the same project context. No separate platform launch or additive demand is established.",
    },
    "sources": [
        {"url":cloud_url,"locator":"Final Kickstarter campaign total and native project metadata."},
        {"url":"https://cj-leung.itch.io/cloudbreaker-alliance/devlog/749312/cba-core-rulebook-v1051-update","locator":"Released Core Rulebook PDF v1.051, June 2024."},
        {"url":"https://www.cloudbreakerrpg.com/pages/playtest-material","locator":"Hexcrawl Rule v0.30 and two rough maps."},
        {"url":"https://cdn.shopify.com/s/files/1/0740/6826/3232/files/Alpha_Playtest_Hexcrawl_V0.3.pdf?v=1736705513","locator":"PDF pp. 1–5, compare core travel to campaign hex exploration."},
        {"url":"https://cloudbreaker-alliance.backerkit.com/hosted_preorders","locator":"Later preorder totals, no additional Kickstarter credit."},
    ],
}
json_file(local/"cloudbreaker-alpha-evidence.json", cloud_proof)
row={**cloud,"verdict":"included","rule":"publisher_provides_exact_playable_regional_hex_alpha",
     "scope_evidence_ref":"cloudbreaker-alpha-evidence.json", "scope_evidence":cloud_proof["evidence"]["ready_scope"]}
(local/"current-publisher-scope-decisions.ndjson").write_text(json.dumps(row,ensure_ascii=False)+"\n")

vow_url = "https://www.kickstarter.com/projects/crawlclub/righteous-vow-5-a-rpg-zine-for-old-school-gaming"
vow, current = identity("righteous-vow-5.html", vow_url, 820959857, 476, "2026-11-17", False)
explicit_tiers = [a for a in current["rewards"] if a.get("id") in {11491311,11523591,11523604}]
estimated = sorted({datetime.fromtimestamp(a["estimated_delivery_on"], timezone.utc).strftime("%Y-%m") for a in explicit_tiers})
assert estimated
json_file(local/"righteous-vow-5-evidence.json",{
    "campaign":vow,"disposition":"held_for_regional_scale_and_release",
    "demand_unit":"Final Kickstarter gross sponsorships; comparison pages are interim.",
    "scope":"Official campaign names The Mirrored City beneath the ruins of Mordris Dire. Original rewards include digital maps. A third-party description calls it a hexcrawl while describing a city map and a 72-room dungeon. Whether it includes a regional hex map remains unconfirmed.",
    "release":"Original display gives estimated delivery for clearly described PDF, softcover and hardcover reward tiers. A final version with regional map has not been verified.",
    "estimated_edition_delivery_months":estimated,
    "sources":[{"url":vow_url,"locator":"Final 476 Kickstarter sponsorships, exact native launch and product summary."},
               {"url":vow_url+"/rewards","locator":"Tiers 11491311, 11523591 and 11523604, digital maps and estimated delivery."},
               {"url":"https://www.mynextpledge.com/game/righteous-vow-5-a-rpg-zine-for-old-school-gaming","locator":"Comparison description for regional scale hold."}],
    "counts_towards_reviewed":False,"counts_towards_known":True,
})
(local/"supplemental-original-population.ndjson").write_text(json.dumps(
    {**vow,"population_basis":"original native project and launch date, absent from named known inventory after exact replay",
     "scope_disposition":"held_for_regional_scale_and_release","scope_evidence_ref":"righteous-vow-5-evidence.json"},
    ensure_ascii=False)+"\n")
