"""Write identity-matched external verification for the Ulule slice."""
import json
from pathlib import Path
import sys
base=Path(sys.argv[1])
rows={r["native_id"]:r for r in map(json.loads,(base/"ulule-sample.ndjson").read_text().splitlines())}
p=rows[112352]
ruling=dict(p,status="excluded_confirmed_local_board_game",
    rule="Published Dutch edition is a competitive prison escape game. Movement is among locations within one prison; the creator subtitle expressly identifies the same Dutch offering.",
    secondary_sources=["https://www.subcultures.nl/graaf-je-vrij.html","https://spellenbunker.nl/bordspellen/graaf-je-vrij/"],
    publisher="https://bannan.be/product/graaf-je-vrij/")
(base/"ulule-source-decisions.ndjson").write_text(json.dumps(ruling,ensure_ascii=False)+"\n")
held=[
    dict(rows[185816],status="withheld",
      source="https://zencastr.com/z/5SarZRCy",
      publication="https://www.bdbase.fr/bd/toxic-dump-planet-balade-en-terres-hostiles",
      separate_adaptations="https://www.boardgame.fr/2025/04/14/toxic-dump-planet-aura-son-jeu-de-societe/",
      finding="Creator interview describes a published guide to places, characters and creatures. ISBN 9782955258644. Archived author copy identifies an artbook and lore bible. Separate planned tabletop projects do not establish regional hex rules for this book. Original campaign body inaccessible."),
    dict(rows[252],status="withheld",finding="Archive pitch insufficient to distinguish playable genre and scope. Original campaign body unavailable."),
    dict(rows[173543],status="withheld",finding="Archive title and survival hook insufficient. Original campaign body unavailable."),
    dict(rows[158345],status="withheld",finding="Tolkien fanzine could contain mixed content. Original campaign body unavailable."),
    dict(rows[82152],status="withheld",finding="Archive identifies wargame bases and terrain. V2 route needs identity distinction from a prior offer before numerical credit."),
]
(base/"material-checks.json").write_text(json.dumps(held,ensure_ascii=False,indent=2)+"\n")
holds=base/"ulule-holds.ndjson"
holds.write_text("".join(l+"\n" for l in holds.read_text().splitlines() if json.loads(l)["native_id"]!=112352))
