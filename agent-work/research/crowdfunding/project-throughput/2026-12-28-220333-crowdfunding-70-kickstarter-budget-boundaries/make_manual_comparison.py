"""Resolve projects with explicitly local materials in their primary funded offers."""
import json
from pathlib import Path
import sys

from screen_bulk_originals import evidence

folder=Path(sys.argv[1])
raw={}
for path in folder.glob("original-warcs-*.ndjson"):
    for row in map(json.loads,path.open()):
        if row.get("native_id") and not row.get("error"):
            raw[row["native_id"]]=row

manual=[]
verdicts=[]
for native,source,scope,terms in (
    (1112654471,"https://www.kickstarter.com/projects/60680001/ironwood-engraving-affordable-role-playing-tokens",
     "Engraved hardwood character tokens and modular 3-by-3 inch dungeon accessories. The bespoke map pledge explicitly delivers dungeon tiles, accessories and tokens; the claimed map scale is an encounter or dungeon.",
     ("Dungeon Accessories","Dungeon Accessory Tiles")),
    (1655130485,"https://rpgblacksmith.com/rpg-forest-map/rpg-forest-map.htm",
     "The author identifies every print or PDF tile as 6-by-6 inches for 25–30 mm miniatures, with trees, one woodcutter house, goblin figures and one cavern. A separate reward bundles an executable videogame.",
     ("6x6 inches","25mm, 28mm and 30mm gaming scales")),
    (175886512,"https://www.kickstarter.com/projects/1054533542/dragons-gameboard",
     "Original author explicitly offers a square 20-by-20 combat grid, square painting, character tokens, initiative and pre-generated tactical encounters.",
     ("grid maps in tabletop RPG combat","20x20 grid","some squares")),
):
    project=raw.get(native)
    if not project or not all(term in project["story"] for term in terms):
        continue
    entry={**evidence(project),"platform":"Kickstarter","primary_public_source":source,"basis":scope,
           "literal_local_scale_markers":terms,"rule":"original_rpg_accessory_local_map_scale",
           "disposition":"excluded","verdict":"excluded"}
    manual.append(entry)
    verdicts.append(entry)
for native,details,marker in (
    (1904186365,{"disposition":"confirmed_funded_hexcrawl_core_rules","gross_sponsorships":259,
        "unit":"gross_campaign_sponsorships","rule":"confirmed_core_hexcrawl_method_creator_and_released_edition",
        "game":"Champions of ZED","edition_role":"standalone core rules","suggested_use":"create and hexcrawl operations; check role attribution against v7",
        "author_hex_encounters":"https://boggswood.blogspot.com/2011/11/chance-of-discovery.html",
        "author_creation_background":"https://boggswood.blogspot.com/2011/07/",
        "released_edition":"https://www.nobleknight.com/P/2147746851/Champions-of-ZED-Kickstarter-Edition",
        "basis":"The Kickstarter funded a complete core rules book with random world creation and guidelines for creating and running hexcrawl adventures. The creator describes optional encounter checks per new hex in the development notes. The signed released Kickstarter edition is independently documented. Verify the final printed optional procedure and locators before using it as a product requirement.",
        "rating_state":"Await coverage threshold and v8 replay; separate system from OD&D and Dragons at Dawn."},"creating and playing Hexcrawl"),
    (2135394627,{"disposition":"confirmed_region_hex_atlas_mixed_campaign","gross_sponsorships":1276,
        "unit":"gross_campaign_sponsorships","rule":"finished_regional_hex_atlas_confirmed_native_reward",
        "game":"Glorantha setting","edition_role":"Atlas companion and setting reference","suggested_use":"mapped regional hex contents and reference only",
        "primary_released_atlas":"https://www.chaosium.com/argan-argar-atlas-pdf/",
        "publisher_mapping_use":"https://www.chaosium.com/blogargan-argar-atlas-now-available-free-for-use-in-jonstown-compendium-creations/",
        "basis":"The Kickstarter states that achieved map stretch goals added five-mile regional hex maps. The Argan Argar Atlas was a distinct pledge reward; other pledges could omit the atlas. Chaosium confirms the published atlas contains settlements, ruins and terrain, and authorizes location and trail overlays within Jonstown Compendium. No particular game's core movement, generation or random stocking is established by this campaign.",
        "rating_state":"Campaign gross only; attribution to a specific rules edition and any grant of a scenario coefficient require v8 verification."},"hex maps five miles wide"),
):
    project=raw.get(native)
    if project and marker.casefold() in project["story"].casefold():
        item={**evidence(project),"platform":"Kickstarter","verdict":"included",**details}
        manual.append(item)
        verdicts.append(item)
comic=raw.get(1913274665)
if comic and "The Entire Series. A PDF of the entire H.P. Lovecraft versus Aleister Crowley series" in " ".join(comic["rewards"]):
    item={**evidence(comic),"platform":"Kickstarter","primary_public_source":comic["canonical_url"],
          "basis":"The funded primary work is the author's comic series about Lovecraft and Crowley. A paid reward provides a PDF of that named series, and another funds PDF issue one. Earlier graphic novels mentioned in the creator biography are distinct products.",
          "rule":"named_comic_series_delivered_in_paid_issue_reward","disposition":"excluded","verdict":"excluded"}
    manual.append(item)
    verdicts.append(item)
for native,details in (
    (1026630838,{"disposition":"held_for_grid_and_overland_rules","released_edition":"https://www.nobleknight.com/P/2147738830/Rise-of-the-Cult-of-Nagfa",
        "basis":"Original creator offers both overland and dungeon maps at printed book tiers and a separate overland poster as a stretch goal. The available product listing confirms release but provides neither overland map geometry nor travel rules."}),
    (925144054,{"disposition":"held_for_actual_atlas_geometry","release_publisher":"https://kheperapublishing.com/khepera-publishing-home/atlantis-the-second-age/",
        "basis":"The funded Geographica is an explicit geography supplement with city, ruin and plot material and a separately tiered Atlantean map pack. The publication and core product are distinct; a qualifying regional hex operation is unverified."}),
    (1362527572,{"disposition":"held_for_core_hex_procedure_and_map_pack","release_publisher":"https://kheperapublishing.com/khepera-publishing-home/atlantis-the-second-age/",
        "basis":"The core offering and a choice of Atlantean map pack are identifiable. The original source includes both standalone core and mixed reward tiers. Require map geometry, scale and core procedure before using the campaign as sponsorship for a hex scenario."}),
    (2025939437,{"disposition":"held_for_released_edition_and_usable_hex_procedure","gross_sponsorships":117,
        "basis":"Original creator offered a world-spanning Savage Worlds setting. The separate physical foldout map required USD 3000, above the campaign outcome of USD 2433. The advertised setting map and the unachieved foldout are distinct claims. Published procedures are unverified."}),
):
    if project:=raw.get(native):
        manual.append({**evidence(project),**details})
project=raw.get(284987919)
if project:
    manual.append({**evidence(project),"disposition":"held_for_regional_geometry_and_paid_scope",
        "primary_core_edition":"https://feralgamersinc.itch.io/delve-2nd-edition",
        "publisher_2021_separate_expansion":"https://www.indiegogo.com/en/projects/jlasarde-18325858/delve-second-edition-city-of-gnarling/updates/13",
        "independent_reading":"https://deathtrap-games.blogspot.com/2020/05/product-review-castaways-guide-to.html",
        "basis":"Publisher confirms a released RPG exploring Cragbarren. A separately revised Guide is documented and the review distinguishes regional sites from dungeon plans. No public primary regional grid or procedure was confirmed for the Kickstarter edition, and the 2021 Indiegogo expansion is outside the crowdfunding platform list."})
previous_dir=folder.parent/"next83"
previous_raw=previous_dir/"original-warcs-00000-03200.ndjson"
if previous_raw.exists():
    with previous_raw.open() as stream:
        twiink=next((x for x in map(json.loads,stream) if x.get("native_id")==436117137),None)
    if twiink and "triangular blocks contained a set of Color LED" in twiink["story"] and any("6 blocks" in lot for lot in twiink["rewards"]):
        entry={**evidence(twiink),"platform":"Kickstarter","gross_sponsorships":None,
               "primary_public_source":"https://www.kickstarter.com/projects/1319088086/twiink-a-billion-shapes-smart-led-puzzle",
               "independent_date_and_product":"https://11tech.wordpress.com/2014/12/12/twiink-das-leuchtende-ratsel/",
               "basis":"The December 2014 campaign sells packs of 6, 12 or 24 modular light-up blocks. Their phone app controls LED colour and flashing patterns. The original verified transaction is an electronic puzzle component set.",
               "rule":"personally_controlled_led_puzzle_hardware",
               "disposition":"excluded","verdict":"excluded"}
        manual.append(entry)
        verdicts.append(entry)
if manual:
    (folder/"regional-review.json").write_text(json.dumps(manual,ensure_ascii=False,indent=2)+"\n")
    output=folder/"reviewed-local-scales.ndjson"
    with output.open("w") as stream:
        for record in verdicts:
            print(json.dumps(record,ensure_ascii=False),file=stream)
    holds=folder/"kickstarter-bulk-open-holds.ndjson"
    resolved={row["native_id"] for row in verdicts}
    candidates=folder/"kickstarter-bulk-decisions.ndjson"
    remaining=[line for line in candidates.open() if json.loads(line)["native_id"] not in resolved]
    candidates.write_text("".join(remaining))
    pending=[line for line in holds.open() if json.loads(line)["native_id"] not in resolved]
    holds.write_text("".join(pending))
else:
    (folder/"reviewed-local-scales.ndjson").touch()
