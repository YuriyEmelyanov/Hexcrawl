"""Preserve title-specific publisher checks separate from the archived intake."""
import json
from pathlib import Path
import sys
folder=Path(sys.argv[1])
rows=list(map(json.loads,(folder/"gamefound-stock.ndjson").read_text().splitlines()))
accepted={
  5401: ("Director's store explains a 16-round roll-and-write dog walk in a single park, with local encounters and park spots.",["https://teetotumgames.com/product/paw-by-paw-print-play/","https://gamefound.com/en/projects/teetotum-game-studios/paw-by-paw"]),
  5428: ("Creator identifies the board with spots for location cards in occupied Kraków. The original offer covers a city board and scenario events within the city.",["https://gamefound.com/en/projects/francis-kwoczynski/persecuted-cracow/updates/24","https://krknews.pl/mlodzi-tworcy-zbieraja-na-gre-o-okupowanym-krakowie-zaczelo-sie-od-marzenia-o-prostej-grze-survivalowej/"]),
  5586: ("Creator describes local hidden movement in an enclosed hide-and-escape board with spot-based preparation for a last showdown. Season compatibility concerns local boards.",["https://gamefound.com/en/projects/ice-makes/terrorscape-2/updates/4","https://gamefound.com/zh/projects/ice-makes/terrorscape-2/updates/46"]),
  6941: ("Publisher describes the premium edition as the three seasons of a shared mana and customizable deckbuilding card game. Offer is card collections from that ruleset.",["https://gamefound.com/en/projects/double-combo-games/mage-noir-black-and-gold-edition","https://gamefound.com/en/projects/double-combo-games/mage-noir-black-and-gold-edition/updates/19"]),
  8147: ("Publisher confirms the boxed decks of 101 cards each plus optional 5E stats for individual prompts. Original Gamefound launch attracted pledges before creator announced the separate Kickstarter relaunch.",["https://www.jasonanarchygames.com/games/1yulokjzuy0mlbl61tp7gewfh9658q","https://gamefound.com/en/projects/jason-anarchy/dazzling-dungeon-decks/updates/3","https://www.kickstarter.com/projects/drinkingquest/dazzling-dungeon-decks"]),
}
material={
  5692: ("Creator's PDF is already sold. Regional hex rules remain unverified.", ["https://gamefound.com/en/projects/arispen/blunderbuss","https://hetmanczyk.itch.io/blunderbuss-rpg"]),
  5921: ("Solar-system travel campaign confirmed with planned printed materials and a released digital game. No hex procedure verified.", ["https://gamefound.com/en/projects/quinnsilver-studios/heliosail","https://quinnsilver.gumroad.com/l/heliosail"]),
  6170: ("Publisher presents travel between city states and environments. Format of regional exploration is unresolved in the accessible text.", ["https://gamefound.com/en/projects/black-dice-lobby/picaria-un-vecchio-nuovo-mondo"]),
  8640: ("Original Trail procedure uses Areas, each with distance, hazard, traits and ingredients. The quickstart's regional illustration uses named regions and routes. No verified hex operation in the Polish campaign's full selection of products, so leave this localization unresolved.", ["https://horribleguild.com/us/wilderfeast-in-depth-look-3-the-trail/","https://horribleguild.com/us/wp-content/uploads/2024/09/WILDERFEAST-Quickstart-1.6.pdf#page=26","https://gamefound.com/en/projects/kensumi/wilderfeast"])
}
with (folder/"gamefound-decisions.ndjson").open("w") as a,(folder/"gamefound-holds.ndjson").open("w") as h:
    found=set()
    for r in rows:
        native=r["native_id"]
        found.add(native)
        if native in accepted:
            reason,sources=accepted[native]
            print(json.dumps(dict(r,status="excluded_confirmed_nonregional_scope",rule=reason,format_evidence=sources),ensure_ascii=True),file=a)
        else:
            reason,sources=material.get(native,("The archived pitch does not establish a definite applicable scenario or distinct launch.",[]))
            print(json.dumps(dict(r,status="withheld",reason=reason,format_evidence=sources),ensure_ascii=True),file=h)
    if not (set(accepted)|set(material))<=found:
        raise ValueError("Some observed Gamefound launches are not in the native archived residual.")
(folder/"material-checks.json").write_text(json.dumps([dict(r,finding=material[r["native_id"]][0],sources=material[r["native_id"]][1]) for r in rows if r["native_id"] in material],ensure_ascii=False,indent=2)+"\n")
