"""Reproduce sourced TTRPG scope checks without retaining entire project bodies."""
import json
from pathlib import Path

root = Path(__file__).parent
records = {
    233141: {
        "game": "Draconis / D&D 5e",
        "offer": "Merveilles cachées; second dragon bestiary, compatible with the 2014 and 2024 rules.",
        "evidence": "Creator confirmed 830+ participants on 5 November when the initial funding ended. The public page later showed 887 contributions after extension through 6 December. The API separately reports supporters_count, a different field. Reward 6283844 is titled CARTOGRAPHE and has orders_count 6. Visible options describe book editions. Those orders are neither additional campaign supporters nor proof of a regional map.",
        "delivery": "Creator's 9 November preview describes the book as in progress. That is not delivery.",
        "sources": ["https://fr.ulule.com/draconis-creatures-2/news/", "https://api.ulule.com/v1/rewards/6283844"],
        "disposition": "hold_bestiary_no_confirmed_regional_hex_mechanic",
    },
    223505: {
        "game": "Brancalonia / 5e",
        "offer": "Monstres & Marmites, Guide du Petit Rusé and Terres furieuses, with back-catalogue tiers.",
        "evidence": "Creator announcement lists the atlas and an adventure collection with several explorable islands. Campaign paragraph 62 specifies Le dernier voyage de la Balourde as an island adventure. Evidence identifies regional material, but does not show traversal of hex cells or the share of pledges for a relevant book.",
        "sources": ["https://black-book-editions.fr/forums.php?topic_id=93918",
                    "https://www.acheron.it/en/negozio-english/Brancalonia-Terre-Furiose-e-Altri-Sporchi-Lavoretti-Versione-DIGITALE-p690643770",
                    "https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/495647-sample.pdf#page=5",
                    "https://bergamo2023.comicon.it/news/209/l-ultimo-viaggio-della-balorda-fascicolo-speciale-di-brancalonia-a-comicon-bergamo.html"],
        "released_original": "Acheron publishes the Italian volume. Its preview table of contents places the adventure in the 89–103 section. Comicon's earlier standalone booklet inventory confirms a map of the Isle of Alcina and Mezzo Mare. The preview does not show the adventure pages. The Italian original and French funding are distinct editions; publication of the former does not prove delivery of the latter.",
        "disposition": "hold_region_confirmed_grid_and_allocable_tier_unverified",
    },
    157327: {
        "game": "Les Ombres d’Esteren",
        "offer": "La Rivière Noire; theme, scenarios, music, concert and opportunities for earlier publications.",
        "evidence": "Older awards for cartography appear in the pitch. Neither relevant hex geography of this specific edition nor its item-level backer allocation was verified; the campaign combines media.",
        "delivery": "Projected PDF autumn 2026 and physical dispatch spring 2027; date plan alone does not confirm delivery.",
        "sources": [],
        "disposition": "hold_mixed_offer_and_no_confirmed_regional_hex_mechanic",
    },
    223510: {
        "game": "Last Sabbath",
        "offer": "French core solo or group journaling rules. Add-on listings name separate products, including Tainted Grail and Dragons.",
        "evidence": "The separate Dragons offer mentions a city map. Do not assign the campaign gross total to a bonus or to a different game shown in the same catalogue.",
        "sources": [],
        "disposition": "hold_mixed_offer_with_no_verified_relevant_allocation",
    },
    223508: {
        "game": "Helluva Town",
        "offer": "French game with urban scripts and an optional A1 city map.",
        "evidence": "Campaign description paragraph 12 describes a panorama of the city. That is an urban map at an unspecified geometry. Regional application was not confirmed.",
        "delivery": "Campaign projected spring 2027.",
        "sources": [],
        "disposition": "hold_city_map_does_not_confirm_regional_hex",
    },
    160095: {
        "game": "Elder Quest Season 1",
        "offer": "Multi-module anthology, with separately selectable modules in several systems.",
        "evidence": "Campaign total covers the portfolio. Reward listing establishes individual module offers including Aria and Cthulhu. Dead Raisers has a developed fictional county and map material, but no verified regional hex overlay or adequate attributable tier total.",
        "sources": [],
        "disposition": "hold_multi_system_multi_module_no_allocable_hex_signal",
    },
    125071: {
        "game": "Hellfest Apocalypse",
        "offer": "Separate native campaign; the creator also listed a catch-up reward for Elder Quest's Hellfest: Dead Raisers.",
        "evidence": "Supplementary reward availability cannot move the whole campaign gross to a module or count the material twice. The separately displayed order counters do not establish deduplicated uptake or a hex map.",
        "sources": ["https://www.ulule.com/elder-quest/"],
        "disposition": "hold_cross_offer_with_no_verified_relevant_allocation",
    },
    197555: {
        "game": "Les Contes de Kryith",
        "offer": "Narrative RPG with an illustrated mixed offering and tarot-related components.",
        "evidence": "Regional hex layout and applied rules were not confirmed. The crowdfunding page is a funding witness, not a released rules witness.",
        "sources": [],
        "disposition": "hold_mixed_offer_and_no_confirmed_regional_hex_mechanic",
    },
    223911: {
        "game": "Noob / Olydriverse",
        "offer": "Les Maîtres du lore funds the second lore encyclopedia and related media or back-catalogue rewards.",
        "evidence": "Campaign description paragraphs 16–18 describe an encyclopedia, while paragraphs 25–26 place the physical game rules, screen, maps and playable modules in a separate prospective 2028 campaign. Creator's official launch statement corroborates the sequence. The encyclopedia's support cannot be treated as support for that future rules edition.",
        "sources": ["https://olydriverse.com/les-maitres-du-lore/", "https://olydriverse.com/grande-consultation-de-la-commu/"],
        "disposition": "excluded_encyclopedia_and_future_distinct_rpg",
    },
    230596: {
        "game": "Game of Rôles Odyssée / Aria continuation through Sheol",
        "offer": "Funds production of a twenty-episode actual-play season. Select higher rewards include access to the played scenarios.",
        "evidence": "Campaign description paragraphs 8–12 distinguish the new season from the earlier Sheol crowdfunding; no aggregate or previous season is added. Direct API reward IDs 5602577/5608061 (23/61 orders) describe post-episode scenario access. Higher rewards 5602580/5608095 (36/58 orders) include prior rewards and audience influence in a private community. Reward orders are not independently attributable viewers, masters, or hexcrawl users. Regional hex procedures in those restricted scenarios were not verified.",
        "sources": ["https://api.ulule.com/v1/rewards/5602577", "https://api.ulule.com/v1/rewards/5608061", "https://api.ulule.com/v1/rewards/5602580", "https://api.ulule.com/v1/rewards/5608095"],
        "disposition": "hold_actual_play_with_uninspected_tier_only_scenarios",
    },
    222231: {
        "game": "Dungeon of Fitness / La Communauté des Abdos",
        "offer": "Les Deux Fours and Le Repos du Roi; two gamebook supplements which can also be played individually.",
        "evidence": "Campaign description paragraph 44 makes constellation locations and meditation or recovery exercises into the astral movement framework. The publisher separately describes culinary trials and mental exercises. Individual, dual-supplement and trilogy reward packages are visible. Orders must not be added to the gross campaign support. Regional hex cells and hex travel remain unverified. Distinguish the supplements from the original RPG and fitness card collection.",
        "sources": ["https://www.dungeonoffitness.com/les-deux-fours-le-repos-du-roi", "https://www.dungeonoffitness.com/collection-performance-et-concentration"],
        "disposition": "hold_symbolic_constellation_travel_grid_unknown",
    },
    211226: {
        "game": "Princesse Gardienne / Princess Guard",
        "offer": "French edition of Amalara Game Studio's standalone family RPG, by David Garrett, written for the VRBS system.",
        "evidence": "Original publisher lists a setting introduction and 18 missions in the Floating Islands of Orthavia. French publisher confirms availability on 13 August 2026. A playable regional hex map, hex movement, or a method for populating hexes is unverified. Distinct from Ryan Lynch's Perils & Princesses.",
        "delivery": "French PDF commercially available through the publisher.",
        "sources": ["https://amalara.com/products/princess-guard", "https://www.laloutreroliste.com/2025/05/16/princesse-gardienne-a-la-rescousse/", "https://www.laloutreroliste.com/category/princesse-gardienne/", "https://www.laloutreroliste.com/store/princesse-gardienne/507-princesse-gardienne-pdf.html"],
        "disposition": "hold_released_adventure_rpg_no_confirmed_regional_hex_mechanic",
    },
    224019: {
        "game": "Pas un Démon / Not a Demon",
        "offer": "French translation of Cezar Capacle's solo/cooperative core game, with Kismet PDF bonus.",
        "evidence": "Publisher rules summary selects one of eight cities per mission and then moves to another city. Inspectable map shows the island and city destinations, not a hex grid. Creator offers the original map and lists the original game as released. Published stretch poster threshold is EUR 4,000; API recorded EUR 2,993. Reward orders are not added to campaign supporters.",
        "sources": ["https://www.laloutreroliste.com/collection-cezar-capacle/pas-un-demon/", "https://media.ulule.com/presales/9/1/0/4/2/2/224019/paliers_pasundemon-4000.AjEq2G6HJg.png", "https://capacle.itch.io/not-a-demon"],
        "disposition": "excluded_city_mission_point_selection",
    },
}

snapshot = root / "captures-snapshot.ndjson"
source = snapshot if snapshot.exists() else root / "captures.ndjson"
for line in source.read_bytes().split(b"\n")[:-1]:
    observed = json.loads(line)
    entry = records.get(observed["native_id"])
    if entry:
        for field in ("native_id", "title", "launch_utc", "deadline_utc", "source_url", "canonical_url", "body_sha256", "status", "finished", "goal_raised", "supporters_count", "amount_raised", "currency"):
            entry[field] = observed[field]
        entry["campaign_unit"] = "Ulule API supporters_count, gross by original launch"
        entry["rating_input"] = None
        entry["sources"] = [observed["canonical_url"], observed["source_url"], *entry["sources"]]
        entry["platform"] = "Ulule"
        entry["catalogue_comparison"] = {"games_index_ref": "agent-work/research/games-index.json", "v7_rankings_ref": "agent-work/research/crowdfunding/final-2026-12-27-v7-65/rankings.json", "reference_sha": "04efa162c1bb9a9507253123624281cac41b4384", "named_product_match": False, "matching_parent_system_is_not_evidence_for_this_campaign": True}
        entry["dedup_key"] = f"Ulule:{observed['native_id']}"

assert all("native_id" in item for item in records.values())
(root / "regional-evidence.json").write_text(json.dumps(list(records.values()), ensure_ascii=False, indent=2) + "\n")
