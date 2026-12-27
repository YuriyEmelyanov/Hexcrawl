"""Apply source-specific appraisal and retain the unresolved campaign queue."""
from pathlib import Path
import gzip
import json

root=Path(__file__).parent
before=root.parent/"next36"
matches={r["native_id"]:r for r in map(json.loads,(root/"creator-format-matches.ndjson").open())}
unresolved={r["native_id"]:r for r in map(json.loads,(root/"creator-format-unresolved.ndjson").open())}
rows={**unresolved,**matches}
pages={r["source_url"]:r for r in map(json.loads,(root/"creator-pages.ndjson").open())}
taxonomy={
 "fixed_oracle_deck":[1895901298,928205672,195217527,765381523,1140942598,211544286,1569453586,938157733,425910186,2062749829,326237477,1120816741,1031002040,1805868217,1692711247,1774312403,566666956,1751661185],
 "fixed_reading_work":[328938314,1917228913,179910781,1089690523,2108504855,1173721547,568261006,1943435921,907553604,1744398108,1275335554,1391068850,1551380690,2131574699,315067017],
 "physical_consumer_product":[824846009,1082432224,1530929401,2032176694,973242798,60533384,963812191,362612882,238208544,1388754815,80884599,370821564,16650501,2033205318],
 "fixed_board_game":[1295345582,880556423,1349980625,1518068406,768233956,644135789],
 "local_miniature_or_crypt_tiles":[619041508,925952787,330946080,969878501],
 "standard_playing_cards":[623667580,1873469637],
 "electronic_game":[2070461586,1309158611],
}
manual={}
for fmt, ids in taxonomy.items():
    for n in ids:
        row=rows[n]
        page=pages[row["publisher_link"]]
        assert page["status"]=="read" and page.get("http")==200
        manual[n]={"status":"excluded_explicit_non_target_offer","rule":"manual_exact_publisher_"+fmt,
                   "basis":"Publisher identifies the exact funded product by name and provides the stated medium or operation.",
                   "publisher_source":page["final_url"]}
manual.update({
 992684343:{"status":"included_confirmed_planned_generic_travel_encounters","rule":"author_confirmed_travel_decks_funding_scope",
            "gross_campaign_backers":911,"delivery_status":"preorder_estimated_2027_04",
            "basis":"Dice Dungeons confirms 911 for Kickstarter and three system-agnostic travel encounter decks. BackerKit is the preorder portal for the same launch. Published card draws support travel events. Explicit integration with regional hexes and fulfilment remain unverified. Keep outside numerical finished Fill and Ready estimates.",
            "sources":["https://www.kickstarter.com/projects/dicedungeons/roadside-encounters","https://roadside-encounters.backerkit.com/faq","https://roadside-encounters.backerkit.com/hosted_preorders"]},
 2043800332:{"status":"excluded_explicit_non_target_offer","rule":"publisher_preview_sector_jump_route_and_local_maps",
             "gross_campaign_backers":2211,
             "basis":"The anthology has 11 interconnected scenarios. The depicted Nakatomi Sector 1365 map uses jump routes between named star systems, while the official Shear Zone preview shows a local numbered mine map. Funding goes to a Mothership supplement outside the regional hex scenarios.",
             "sources":["https://www.kickstarter.com/projects/magnumgalaxygames/dying-hard-on-hardlight-station-anthology-edition","https://magnum-galaxy-games.itch.io/preview-dying-hard-on-hardlight-station-ns-1365-anthology-edition","https://injectorseat.wordpress.com/wp-content/uploads/2026/09/image-7.png?w=920","https://img.itch.zone/aW1nLzIyNjQ3Mzk0LnBuZw==/original/26u7wi.png"]},
 143734438:{"status":"excluded_explicit_non_target_offer","rule":"publisher_short_village_farm_lair",
            "gross_campaign_backers":207,
            "basis":"Exact Shadowdark edition is a two-to-four-hour local village, farm and lair adventure. Separate 5e editions have their own campaigns.",
            "sources":["https://www.kickstarter.com/projects/587512440/horror-at-devils-run-a-shadowdark-rpg-adventure","https://foundryvtt.com/packages/horror-at-devils-run-shadowdark"]},
 185280642:{"status":"excluded_explicit_non_target_offer","rule":"publisher_local_graveyard_encounter",
            "basis":"The exact module uses a single cemetery encounter area and is published as a 5e one-shot.",
            "sources":["https://fantasygrounds.com/store/product.php?id=GP5EOMM002LINGE"]},
 771730067:{"status":"hold_missing_exact_regional_scope","basis":"Publisher confirms a released Shadowdark adventure, with a town, forest and dungeon. Need the overland map geometry and travel procedure before assigning hex credit.",
            "sources":["https://3x5arcana.itch.io/arc1","https://3x5arcana.substack.com/p/the-spear-of-horrendous-iron-is-live"]},
 727221028:{"status":"hold_mixed_reprint_and_adventure_scope","gross_campaign_backers":6529,"basis":"Nimble publishes the bestiary and offers a distinct new-material pledge tier within this single campaign. An exact contents and rewards match for regional hex procedures is still needed.",
            "sources":["https://www.kickstarter.com/projects/nimblerpg/monsters-and-more-a-nimble-ttrpg-reprint-and-expansion/faqs","https://nimblerpg.com/blogs/news/the-new-kickstarter-is-here"]},
 1512483786:{"status":"hold_missing_exact_regional_scope","basis":"Verified linked Core Tier contains random encounters, hooks, and an introductory adventure. Region and movement procedures remain unresolved.","sources":["https://vortakgames.com/products/twilight-riders-a-weird-west-fantasy-ttrpg-kickstarter-core-tier-by-patrick-james-cullen"]},
 1982267860:{"status":"hold_conflicting_linked_format","basis":"Campaign and linked store title differ and the keychain wording is not adequate to establish the exact funded product."},
 1873469637:{"status":"hold_general_store_scope","basis":"The publisher catalogue confirms a series of decks; check the exact Kickstarter offer and associated products."},
})
for n, m in manual.items():
    assert n in rows
accepted=[]
held=[]
for n,row in rows.items():
    change=manual.get(n)
    if change:
        row.update(change)
        if change["status"].startswith(("excluded","included")):
            row.pop("reason",None)
            accepted.append(row)
        else:
            held.append(row)
    elif n in matches:
        accepted.append(row)
    else:
        row["status"]="hold_unproved_publisher_scope"
        held.append(row)
for name, data in [("kickstarter-publisher-decisions.ndjson",accepted),("kickstarter-publisher-holds.ndjson",held)]:
    (root/name).write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in data))
(root/"material-checks.json").write_text(json.dumps({"automated_matches":len(matches),"final_count":len(accepted),"held":len(held),
 "manual_source_checks":manual,"scope":"Funding figures are gross pledges attached to the separately identifiable Kickstarter launch."},indent=2,ensure_ascii=False)+"\n")
print(len(accepted),len(held))
