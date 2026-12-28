"""Preserve creator-edition statements and resolve only fully verified campaign scopes."""
import json
from hashlib import file_digest
from pathlib import Path
import sys
from screen_bulk_originals import evidence

folder=Path(sys.argv[1])
cases={
305644857:{"disposition":"confirmed_named_hexcrawl_addons_in_mixed_campaign",
 "gross_sponsorships":1213,"unit":"gross_campaign_sponsorships","edition_role":"third printing and separately purchasable hexcrawl supplements",
 "basis":"The 2016 campaign funded the third printing of the core rules. At 600 backers the seven Hex Crawl Chronicles reprints became individually available as add-ons. The achieved campaign count was 1213. Frog God Games documents the published series and Pathfinder and Swords & Wizardry variants. Add-on uptake is unreported.",
 "released_primary":"https://www.froggodgames.com/products/hex-crawl-chronicles",
 "original_reward_terms":"https://www.kickstarter.com/projects/froggodgames/swords-and-wizardry-complete-rulebook-3rd-printing/description",
 "rating_state":"Separate core unit from the seven paid supplements. Do not assign all 1213 to ready hex adventures. The native campaign is already credited for coverage."},

752984857:{"disposition":"confirmed_regional_hex_map_in_optional_reward",
 "gross_sponsorships":259,"unit":"gross_campaign_sponsorships","edition_role":"independent accessory and original local adventure",
 "basis":"The 2017 funded title is a skyship-circus mini-setting with deck plans. The exact Meryath regional hex map is offered separately among earlier Calidar products. The map author documented the printed poster and map scale purpose in 2014. The number of 2017 patrons selecting the map, and whether earlier funding evidence already covers the same asset, require separate attribution.",
 "primary_map_author":"https://bruce-heard.blogspot.com/2014/06/CAL08.html",
 "coverage":"Campaign already counted in the historical native ledger; retain only supplemental relevance.",
 "rating_state":"Keep campaign-gross 259 distinct from map-tier sales. Do not treat the circus or all pledges as a ready hexcrawl."},
765558989:{"disposition":"excluded","rule":"hex_grid_used_for_manufactured_jewellery",
 "basis":"The configurator uses a hexagonal pattern for visitors to design metal jewellery. The funded rewards are physical sterling-silver or plated pendants and chains. No tabletop map is offered.",
 "primary_offer":"https://www.kickstarter.com/projects/charlottedann/hexatope-design-your-own-unique-jewellery"},

432289595:{"disposition":"held_for_regional_use_in_released_editor",
 "basis":"The cancelled creator campaign proposes assembling animated battle maps for a physical tabletop projector: layer existing assets, overlay square or hex grids, position miniatures and track effects. It describes a prototype and a starfield-image compositing example. A released editor and a regional hex-screen operation are unverified."},

2141944521:{"disposition":"excluded","rule":"published_edition_with_campaign_conflict_and_no_hex_procedure",
 "basis":"The released 61-page 4E-era Codex has a campaign guide on p. 4, war campaign structures on pp. 15–36 and NPCs, adventure hooks and treasure on pp. 37–61. The p. 23 map reference tells the referee to reflect political changes. The funded volume provides no procedure for keyed regional hexes, map creation, or hex travel.",
 "released_primary":"https://slangdesign.com/rppr/2010/07/rpg-pdf/codex-of-war-a-new-world-campaign-sourcebook/",
 "publisher_pdf":"https://slangdesign.com/rppr/podcasts/RPPR-Codex-of_War.pdf"},
1735584989:{"disposition":"excluded","rule":"original_educational_cartography_poster",
 "basis":"The funded and published output is a printed educational poster of Earth's surface under twelve cartographic projections. The author describes the 18 × 24 inch screen print. These are world cartography illustrations.",
 "released_primary":"https://thirty81press.com/products/one-earth-br-many-projections-2018"},
332175207:{"disposition":"held_for_paid_edition_overland_maps",
 "gross_sponsorships":1003,"basis":"The original campaign funded Pathfinder and Swords & Wizardry editions. The publisher confirms the megadungeon release. A copy owner identifies a wilderness map without a hex grid in one Swords & Wizardry printing. Neither the Pathfinder map geometry nor the exact campaign-edition wilderness procedure is established.",
 "released_primary":"https://www.froggodgames.com/products/32698",
 "secondary_edition_report":"https://forum.rpg.net/index.php?threads/rappan-athuk-wilderness-map-with-hexes.765514/"},
1007160049:{"disposition":"held_for_unavailable_hex_creation_or_travel_procedure",
 "gross_sponsorships":122,"basis":"Original campaign and publisher preview confirm the core RPG. The accessible preview does not demonstrate regional hex creation, stocking or exploration; the remainder is still open.",
 "released_primary":"https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/133343-sample.pdf"},
1581619506:{"disposition":"held_for_sea_navigation_and_grid",
 "basis":"Publisher copy distributed by Paizo confirms a naval supplement with both ship combat and exploration of uncharted seas. Original creator material mentions a ZEITGEIST world map in a reward. Grid geometry and the journey procedure remain unverified.",
 "released_primary":"https://store.paizo.com/admiral-o-the-high-seas-the-naval-combat-supplement-for-pathfinder-d-d-4th-edition-pdf/"},
}
rows=[]
for path in folder.glob("original-warcs-*.ndjson"):
    with path.open() as stream:
        for record in map(json.loads,stream):
            native=record.get("native_id")
            if native not in cases or record.get("error"):
                continue
            item={**evidence(record),**cases[native]}
            if native==2141944521:
                pdf=folder/"primary/Codex-of-War.pdf"
                if not pdf.exists():
                    continue
                with pdf.open("rb") as file:
                    item["published_pdf_sha256"]=file_digest(file,"sha256").hexdigest()
            rows.append(item)
(folder/"regional-review.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2)+"\n")
exclusions={r["native_id"] for r in rows if r["disposition"]=="excluded"}
with (folder/"regional-source-decisions.ndjson").open("w") as stream:
    for row in rows:
        if row["native_id"] in exclusions:
            print(json.dumps({**row,"verdict":"excluded"},ensure_ascii=False),file=stream)
for label in ("kickstarter-bulk-decisions.ndjson","kickstarter-bulk-open-holds.ndjson"):
    path=folder/label
    lines=[line for line in path.open() if json.loads(line)["native_id"] not in exclusions]
    path.write_text("".join(lines))
