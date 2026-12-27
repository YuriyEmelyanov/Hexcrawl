"""Find creator text about regional maps and record verified formats."""
import json
from pathlib import Path
import re
import sys
from funded_activities import clean

source, out=map(Path,sys.argv[1:3])
MAP=re.compile(r"\b(?:cartes? (?:du monde|de la r[eé]gion|r[eé]gionales?|du territoire|"
               r"des terres|du royaume|de voyage|du continent|pour l.exploration)|"
               r"hexagone[s]?|cartographi\w*|atlas (?:du monde|de la r[eé]gion)|"
               r"travel (?:map|rules|procedures)|cartina del mondo|mapas del mundo)\b",re.I)
RPG=re.compile(r"\b(?:jeux? de r[oô]les?|ttrpg|rpg|r[oô]listes?|"
               r"tabletop|game masters?|ma[iî]tre[s]? du jeu|"
               r"juegos? de rol|gioco di ruolo|jdr|rollenspiels?)\b",re.I)
MANUAL = {
    173956: {
        "title":"Pestilence",
        "decision":"excluded_novel_with_local_illustrated_plan",
        "source":"https://media.ulule.com/presales/6/5/9/3/7/1/173956/395250380_870467980959221_3821278239270634490_n.giBpQTtiBC.jpg",
        "locator":"Co-financed illustrated Plan de Saint Ragondard, 2048 × 1448. Image SHA-256 3a5734e7e63101bc8a39c48cef229725c86d7637b1e4f14b0d37a721754cd3d8.",
        "fact":"The archived publisher offers a horror novel, a prequel, and a potential stretch poster. The original poster shows a drawn village plan with eight numbered buildings and gates, no hex grid. RPG wording refers to the cartographer's experience."
    },
    135348: {
        "title":"Otterwood",
        "decision":"excluded_fixed_boardgame_economy",
        "source":"https://www.lutragames.com/otterwood/",
        "locator":"Devenez une légende du cinéma, Une industrie tumultueuse, Un mode solo.",
        "fact":"Publisher describes a board/card game in which a player staffs films, plays News cards, follows demand trends and wins on points or a completed masterpiece. The solo variants use the same production objectives. The archived campaign's budget funds illustrations and production of this product."
    },
    128025: {
        "title":"Le Compagnon du Sentier",
        "decision":"excluded_actual_pilgrimage_maps",
        "source":"https://www.lesentier.org/boutique/",
        "locator":"Le Compagnon du Sentier, Bertrand Leroy and Thomas Van-Havermaet.",
        "fact":"The publisher and archived description identify practical maps for the 100-km Champsecret to Mont-Saint-Michel footpath alongside narrative chapters. The product page and campaign tie map locations to the real pilgrimage; original description uses role-playing as a literary framing."
    }
}
n=0
cases=[]
tags=[]
with source.open() as inp:
    for row in map(json.loads,inp):
        n+=1
        desc=" ".join(clean(row.get(k)) for k in ("title","pitch","campaign_description","campaign_uses"))
        evidence={k:row[k] for k in ("platform","native_id","title","launch_utc","canonical_url","source_url","body_hash",
                                      "source_fields","queue_position","offset","archive") if k in row}
        if (game:=RPG.search(desc)) and (map_match:=MAP.search(desc)):
            snippets=[desc[max(0,m.start()-42):m.end()+75] for m in (game,map_match)]
            tags.append(dict(evidence,lexical_evidence=snippets))
        if row["native_id"] in MANUAL:
            p=MANUAL[row["native_id"]]
            assert p["title"]==row["title"]
            cases.append(dict(evidence,status=p["decision"],publisher_source=p["source"],
                              locator=p["locator"],observed=p["fact"]))
report={"source_rows":n,
        "legendary_kingdoms_t2": {"status":"held_local_map_unverified", "overview_image":"https://media.ulule.com/presales/8/4/9/8/7/1/178948/carte-repere.GWqVHbvYw5.png",
                                    "sha256":"3597a9253939fec68402ea23dacd0653235b8bcb2f815fa5390eca627419e6eb",
                                    "observation":"Whole-series chart has six colored zones without a hex grid. The promised edition-specific local two-page map still needs an original view before resolving its grid."},
        "anoe_original_map": {"status":"held","campaign_id":5359,"archived_offer_locator":"http://www.gdjeux.com/anoe/carte-alanais/index.html",
                              "observation":"Archived link currently resolves to a graphic studio homepage with no identifiable map."},"lexical_matches_requiring_review":tags,"manual_primary_source_decisions":cases,
        "new_positive_signals":0}
(out/"ulule-regional-scope.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
(out/"ulule-primary-format-decisions.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in cases))
