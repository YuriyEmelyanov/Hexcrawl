"""Preserve material ready-hex evidence, boundary cases and exact alias decisions."""
import csv
import json
from pathlib import Path

root=Path(__file__).parent
records={
    173283:{
        "status":"included",
        "scope":"ready_regional_hexcrawl",
        "gross_sponsorships":125,
        "work":"Primal Quest – Essentials / Primal Quest – L’Essentiel",
        "game_type":"standalone tabletop RPG; French edition of Diogo Nogueira's original",
        "phenomenon":"The core book includes a populated hex map of the Vallée de la Mère in Thaia and an immediately playable regional mini-hexcrawl.",
        "what_is_separate":"The expanded physical poster repeats the core map. The Caverne de notre Peuple is a separate introductory local adventure, while the optional adventures and the screen are distinct components of the same campaign offer.",
        "locators":[
            "Ulule author description paragraphs 1–8, 15–18 and 80–83: released offer, contents, playable regional hex map, repeat poster, cave adventure and goals.",
            "La Loutre Rôliste French product description and PDF listing: currently offered published editions and scope.",
            "Old Skull Publishing press kit: independently confirms complete core rules and the included mini-hexcrawl."
        ],
        "matched_v7_evidence":False,
        "v7_comparison_sha":"6670c0eda88ea59aba471c542d3b10c1bbeff027",
        "v7_files_checked":["evidence.json","rankings.json","report.md"],
        "v7_match_terms":["Primal Quest","173283","primal-quest-jeu-de-role"],
        "public_catalog_check":{"url":"https://games.hexcrawl.ru/","observed_error":"HTTP Error 503: Service Unavailable","status":"unknown"},
        "rating_state":"confirmed ready scenario evidence; rating update deferred until coverage threshold",
        "rating_unit":"gross campaign sponsorships; product tier allocation unavailable; one native campaign, no aggregate or add-on counts appended",
        "other_scenarios":"The observed ready module establishes neither regional hex map creation procedures nor a separate map filling signal by itself.",
        "additional_sources":[
            "https://www.laloutreroliste.com/category/primal-quest/",
            "https://www.laloutreroliste.com/store/primal-quest/223-primal-quest-pdf.html",
            "https://diogo-old-skull.itch.io/primal-quest-press-kit",
            "https://oldskull-publishing.com/primal-quest-essentials/",
        ],
    },
    206084:{
        "status":"hold",
        "scope":"standalone_OSR_travel_rules_and_encounter_tables",
        "gross_sponsorships":96,
        "phenomenon":"Publisher confirms four travel chapters, each with a D44 encounter table, and a campaign construction procedure. The public listing remains in development with demo PDFs. Regional hex geometry and delivery of the full edition are unverified.",
        "additional_sources":["https://maison-nebuleuse.itch.io/selene-oscure","https://maison-nebuleuse.itch.io/selene-oscure/devlog/1092314/dernire-semaine-"],
    },
    9366:{
        "status":"hold",
        "scope":"tactical_hex_robot_board_game",
        "phenomenon":"Original author describes a competitive programmed robot board game. Pieces turn one hex face and move adjacent to gather crystals. Paragraphs 3–4 identify parallel Kickstarter/Ulule releases with combined reward goals; attribution across campaign IDs remains open.",
        "additional_sources":[],
    },
    9614:{
        "status":"excluded",
        "scope":"competitive_tactical_hex_video_game",
        "phenomenon":"Author paragraph 7 states that units move and attack on hex cells in the tactical video game. The units' combat choices concern the tactical board.",
        "additional_sources":[],
    },
}
frames={r["native_id"]:r for line in (root/"captures-snapshot.ndjson").open() if (r:=json.loads(line))}
out=[]
for ident,note in records.items():
    record=frames[ident]
    observed=record["supporters_count"]
    assert note.get("gross_sponsorships",observed)==observed
    out.append(dict(note,platform="Ulule",native_id=ident,title=record["title"],canonical_url=record["canonical_url"],
                    launch_utc=record["launch_utc"],source_sha256=record["body_sha256"],gross_sponsorships=observed,
                    sources=[record["canonical_url"],record["source_url"],*note["additional_sources"]]))
(root/"regional-evidence.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")

pairs=list(csv.reader((root/"alias-candidates.tsv").open(),delimiter="\t"))
distinct={
    55828:"Tome 5 et tome 3 sont deux volumes éditoriaux distincts, confirmés par la description du tome 5.",
    107241:"La description et le titre identifient la troisième saison à financer, en 2020.",
    144767:"La description et le titre identifient la quatrième saison à financer, lancée en 2022.",
    6062:"Frais et programmation d'une manifestation organisée en 2012, distincts de l'édition 2013.",
    10322:"La fête de juin 2013 est distincte de la 17e édition annoncée en juin 2014.",
    12965:"Le calendrier d'ouvrages de tricot porte sur 2014 et l'autre est daté 2016.",
    14402:"La collecte de la classe de neige est de 2014, la campagne apparentée est explicitement datée 2016.",
    21163:"La première campagne finance un séjour en Italie et l'autre un séjour à Athènes, pour deux années universitaires distinctes.",
    22885:"Concert et communication de Noël 2014, distincts de la programmation de Noël 2015.",
    31661:"Financement de l'échange scolaire 2015, distinct du voyage de 2017.",
    38404:"La mission de 2016 et celle de 2013 portent sur des millésimes autonomes.",
    55763:"Le premier volume imprimé de 2017 précède le second volume de 2018.",
    84998:"Les albums portent sur deux sujets nommés différents, Cléa et Miss Julie.",
    89486:"Deux éditions musicales nommées différentes, Divination et Dystopie, annoncées sur des calendriers distincts.",
    93844:"Le premier produit est le livre La nuit des Lunes, l'autre porte sur La petite étoile qui voulait voir le jour.",
    104591:"Le guide 2020–2021 est la première édition; le guide annoncé en 2022 est explicitement numéroté #2.",
    196637:"Le tome 3 et le tome 2 de l'encyclopédie sont des produits d'impression distincts.",
    211560:"Le financement porte sur l'épisode 3 et non l'épisode 2.",
    219762:"La campagne propose le tome 2, l'identifiant rapproché correspond au tome 3.",
    133761:"L'ouvrage interactif illustré et l'aménagement d'un van ont des objets de financement indépendants.",
}
holds={int(r[0]) for r in pairs if int(r[0]) not in distinct}
reason="Titres, formulations ou routes rapprochés : confirmer les objets distincts et les liens entre les lancements."
(root/"alias-evidence.json").write_text(json.dumps([
    {"native_id":int(a),"related_native_id":int(b),"match":kind,"dates":[d1,d2],"titles":[t1,t2],
     "status":"hold" if int(a) in holds else "distinct","reason":distinct.get(int(a),reason)} for a,b,kind,d1,d2,t1,t2 in pairs
],ensure_ascii=False,indent=2)+"\n")
manual=root/"manual.tsv"
items=[line for line in manual.read_text().splitlines() if int(line.split("\t",1)[0]) not in holds]
items.extend(f"{ident}\t0\t-1\thold\t{reason}" for ident in sorted(holds))
manual.write_text("\n".join(items)+"\n")
