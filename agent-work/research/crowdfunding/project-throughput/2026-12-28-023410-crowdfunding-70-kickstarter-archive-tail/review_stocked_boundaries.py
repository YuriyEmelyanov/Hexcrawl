"""Refine the stock verdict for multi-item or tactical formats to its exact promise."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
ledger=folder/"kickstarter-fixed-physical-decisions.ndjson"
manual={
 684255052:("released_tactical_miniatures_campaign",
            "The shipped boxed set uses four 24 by 36 inch tactical tables for eight linked scenarios around an underwater facility.",
            "https://antimatter-games.com/product/deepwars-abyssal-doom-boxed-set/"),
 412862772:("sizable_neoprene_tabletop_surface",
            "Campaign describes tabletop surfaces of 90 × 90 cm and 56 × 76 cm for card games or miniature battles.",
            "https://www.kickstarter.com/projects/juegorama/neoprene-playmats-season-2"),
 75930740:("physical_storage_for_miniatures",
            "The offered STL files produce a modular transport and storage case for physical miniatures.",
            None),
 424130965:("painting_supplies_for_miniatures",
            "The offered STL files produce a palette, handle, paint stand and brush holder.",
            None),
 609238299:("diorama_display_box_for_miniatures",
            "The Kickstarter pitch offers a modular 3D-printed display system for miniatures.",
            None),
}
rows=list(map(json.loads,ledger.open()))
notes={}
with ledger.open("w") as out:
    for row in rows:
        native=row["native_id"]
        if native in manual:
            rule,description,source=manual[native]
            note={"rule":rule,"scope_explanation":description,"product_source":source or row["canonical_url"]}
            row.update(note)
            notes[native]=note
        print(json.dumps(row,ensure_ascii=False),file=out)
(folder/"stocked-boundary-audit.json").write_text(json.dumps(notes,ensure_ascii=False,indent=2)+"\n")
