"""Reconcile confirmed BackerKit Holiday Market native campaigns and review their offers."""
from collections import Counter
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

import reconcile

repo, checkpoint, source, out = map(Path, sys.argv[1:5])
checkpoint_dir = sys.argv[5]
root = Path("agent-work/research/crowdfunding/project-throughput")
campaigns = [
    root / "2026-12-26-200218-crowdfunding-65/holiday-population.json",
    root / "2026-12-26-204951-crowdfunding-65/holiday-population.json",
]
prior_hold = "/c/projects/crumbling-keep-llc/crumbling-keep-holiday-extravaganza"
prior = {prior_hold}
for ref in campaigns:
    prior.update(row["native_id"] for row in reconcile.read(repo / ref)["native_routes"])

def path(value):
    if not value:
        return ""
    match = re.match(r"^/(?:c/)?projects/([a-z0-9_-]+)/([a-z0-9_-]+)(?:/|$)", urlsplit(value).path.casefold())
    return f"/c/projects/{match[1]}/{match[2]}" if match else ""

_, reviewed = reconcile.replay(repo, checkpoint)
reviewed_paths = {path(str(nid)) for platform, nid in reviewed if platform == "BackerKit"}
historical_guard = root / "2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
for part in reconcile.read(repo / historical_guard)["parts"]:
    data = reconcile.read(repo / part["ref"])
    reviewed_paths.update(path(value) for value in data.get("BackerKit", []))

special = {
    "/c/projects/pulp-hummock-press/gods-of-the-forbidden-north-holiday-market-2026": {
        "status":"included_mixed_ready_play_catalog",
        "rule":"The complete released OSE-compatible trilogy is offered alongside referee aids, maps, and other fulfillment alternatives.",
        "scope_locator":"A Massive Old-School Campaign; Choose Your Holiday Bundle; Add-Ons",
        "attribution":"Campaign sponsorships cover this mixed retail offer. Pledges selecting the released hexcrawl trilogy are unreported. The three original Kickstarter funding phases remain separate."
    },
    "/c/projects/inkwell-ideas/inkwell-ideas-holiday-market": {
        "status":"included_mixed_create_develop_catalog",
        "rule":"The campaign offers selectable Hexploration decks and other regional tools alongside sidequest decks, NPC cards and other accessories.",
        "scope_locator":"Bundles of Loot!; pledge-manager deck choices",
        "attribution":"The product selection occurs after pledge. No complete public per-deck pledge count."
    },
    "/c/projects/worlds-by-watt/hot-stuff-holiday-market-cloud-empress-promos": {
        "status":"included_mixed_ready_play_catalog",
        "rule":"The ready-to-ship offer includes the Cloud Empress Land of the Living hex expansion alongside other products and exclusive previous-campaign items.",
        "scope_locator":"Cloud Empress Land of the Living; 71 hexes; prerequisite rulebook and map",
        "attribution":"Pledges for Cloud Empress are unresolved within the mixed holiday offer. Do not duplicate the original Life & Death campaign."
    },
    "/c/projects/third-kingdom-games/hexcrawl-holiday": {
        "status":"included_mixed_ready_create_develop_catalog",
        "rule":"The offer includes the released regional hex adventure From Here to There and hex-mapping materials. Separate titles and individual eligibility remain source-specific.",
        "scope_locator":"Item list; map in From Here to There; 2025 Hex-a-Day Calendar",
        "attribution":"One campaign for multiple regional materials. The observed 42 campaign pledges do not identify per-title or per-system uptake."
    },
}
non_target = {
    "wearable_art_collectible": re.compile(r"\b(?:enamel pins?|stickers?|claw clips|patches|bookmarks|keychains|jewelry|ita bags|hair accessories|apparel|trading cards|plush\w*|tote bags?)\b", re.I),
    "fixed_art_and_comics": re.compile(r"\b(?:signed art|art prints?|painting|comic books?|comics|sketchbooks?|greeting cards?|vinyl decals)\b", re.I),
    "fixed_literature_and_audio": re.compile(r"\b(?:novels?|fiction|audiobooks?|signed fantasy books|signed, personalized copies|signed books|fiction titles)\b", re.I),
    "ordinary_consumer_object": re.compile(r"\b(?:extreme time exposures|guitar straps?|mugs|never needs refilling|cosmetics|makeup)\b", re.I),
    "specific_standalone_game": re.compile(r"\b(?:social deduction|two easy to learn games|engine-building strategy board game|play-at-home escape room|competitive, engine-building|party game|scavenger hunt|playmats|puzzle shop|card game|pitch ridiculous movies ideas|classic characters from the first Red Dragon Inn board game)\b", re.I),
}
rpg = re.compile(r"\b(?:rpg\w*|role.?play\w*|dungeons?|hexcrawl\w*|cartograph\w*|hexmaps?|hex maps?|pathfinder|shadowdark|playable adventures?|worldbuilding|campaign setting|mapmak\w*|quest planner|d&d|5e|map dice|ttrpg\w*|game masters?|rpg books|zines?|bestiary)\b", re.I)
same_run = set()
witnesses = []
decisions = []
holds = []
stats = Counter()
for row in reconcile.read(source):
    native = path(row["canonical_url"])
    if not native or native != row["native_id"] or native in same_run:
        stats["duplicate_or_invalid_route"] += 1
        continue
    same_run.add(native)
    if native in prior or native in reviewed_paths:
        stats["prior_known_or_reviewed_route"] += 1
        continue
    if not row["ended_utc"].startswith("2026-12-01T22:") or row["gross_sponsorships"] <= 0:
        stats["not_confirmed_event_funding_phase"] += 1
        continue
    pitch = row.pop("catalog_pitch")
    row.pop("campaign_ref", None)
    row.update(platform="BackerKit", launch_utc_interval=["2026-11-18T18:00:00Z",row["ended_utc"]])
    if verdict := special.get(native):
        row.update(verdict)
    elif row["category"] != "role-playing-games" and not rpg.search(pitch):
        for kind, pattern in non_target.items():
            if pattern.search(pitch):
                row.update(status="excluded_explicit_non_target_offer",rule=kind)
                break
    if "status" in row:
        decisions.append(row)
    else:
        row.update(status="withheld",reason="Mixed or under-specified reward assortment requires a scope check.")
        holds.append(row)
    witnesses.append(row)

for filename, records in [
    ("backerkit-holiday-decisions.ndjson", decisions),
    ("backerkit-holiday-holds.ndjson", holds)
]:
    (out / filename).write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in records), encoding="utf-8")
with (out / "holiday-population-provenance.ndjson").open("w", encoding="utf-8") as file:
    for row in witnesses:
        fields = {k:v for k,v in row.items() if k not in {"attribution", "scope_locator"}}
        print(json.dumps(fields,ensure_ascii=False), file=file)
population = {
    "scope": "Documented launch of a distinct BackerKit funding phase during Holiday Market, 18 November to 1 December 2026. A roster entry requires a funded native campaign card with the original Ready-to-Ship event phase and individual end time and backer count.",
    "adjustment": len(witnesses), "adds_reviewed_verdicts":0,
    "platforms":{
        "BackerKit":{
            "previous_minimum":578, "new_minimum":578+len(witnesses),
            "prior_population_refs":[ref.as_posix() for ref in campaigns]+[(root / "2026-12-26-194945-crowdfunding-65/crumbling-evidence.json").as_posix()],
            "prior_historical_guard_ref":historical_guard.as_posix(),
            "added_native_ledger_ref":checkpoint_dir+"/holiday-population-provenance.ndjson",
            "source":"https://www.backerkit.com/c/events/holiday-market-2026",
        }
    },
    "comparison": "January-February Pintopia, prior-year launches, and the 2025 Mausritter event are disjoint in date. Both of the previous qualifying late-2026 event batches and Crumbling Keep's separately counted phase are removed. A native route surfaced through a verified BackerTracker alias is normalized once. The 217-event total does not count as an additional aggregate.",
    "screening":dict(stats, exact_first_party_cards=len(reconcile.read(source)), thematic_decisions=len(decisions), scope_holds=len(holds))
}
(out / "population-update.json").write_text(json.dumps(population,ensure_ascii=False,indent=2)+"\n", encoding="utf-8")
(out / "material-checks.json").write_text(json.dumps([row for row in decisions if row["native_id"] in special],ensure_ascii=False,indent=2)+"\n", encoding="utf-8")
