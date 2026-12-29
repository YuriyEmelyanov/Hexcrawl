"""Record primary-source findings and quarantine potential aliases."""
import csv
import json
from pathlib import Path

root = Path(__file__).parent
records = {
    28035: ("hold", 154, "The author funds the core book and lists regional and city sketches and random tables. Regional hex procedures are unverified.", ["https://grog-web.lutindemer.fr/jeux/planete-hurlante/planete-hurlante-fr"]),
    25585: ("hold", 195, "The original funds the core rulebook and map. The official Entoma map image has geographic borders with no regional hex grid. Procedures or supplements remain unverified.", ["https://odonata-editions.fr/produit/carte-dentoma/", "https://i0.wp.com/odonata-editions.fr/wp-content/uploads/2024/05/Carte.png?fit=600%2C423&ssl=1", "https://grog-web.lutindemer.fr/jeux/insectopia/insectopia-fr"]),
    41398: ("hold", 275, "The author's quickstart p. 3 directs the referee to sketch streets and create the refuge through questions. No regional-hex coverage verified in the base book.", ["https://www.vivienfeasson.com/wp-content/uploads/2016/10/Librete-Kitdemo.pdf#page=2"]),
    126645: ("excluded", None, "Published rules p. 1 uses a five by five square sewer-tile layout and a matching-pair memory objective.", ["https://cdn.1j1ju.com/medias/f3/3a/b3-new-dog-city-regle.pdf#page=1", "https://forum.trictrac.net/t/article-new-dog-city-premiere-aventure-de-tigabloo/217423"]),
    56605: ("excluded", None, "Author paragraphs 4, 5 and 9 describe a fixed pirate race board game with five island zones, dice and a seven-trophy win condition.", []),
    19235: ("hold", 133, "Author describes redrawing a map of France for local adaptation. Regional hex geometry or procedures remain unverified.", []),
    30963: ("hold", 78, "Author confirms a regional setting named Nérélie and tactical maps. Regional map mechanics remain unverified.", []),
    6861: ("hold", 38, "Narrative space episodes and a separate Compagnon. Regional hex procedures remain unverified.", []),
    416: ("hold", 38, "Mixed offer of gamebooks, roleplaying game and a printed Magnamund map. No verified regional hex procedure or campaign subdivision.", []),
    111250: ("hold", 720, "Second edition bundle. The author states the standalone supplement was not available during the funding window and was later available as a late pledge. Regional hex fit and campaign allocation unverified.", []),
    6586: ("hold", None, "Original tabletop RPG author confirms six regions in an interview. Regional hex procedures remain unverified.", ["https://scriiipt.com/2014/04/jdr-le-dernier-bastion-lauteur-repond-a-nos-questions/"]),
}
rows = {r["native_id"]: r for line in (root/"captures-snapshot.ndjson").open() if (r := json.loads(line))}
out = []
for ident, (status, count, evidence, external) in records.items():
    r = rows[ident]
    actual = r.get("supporters_count")
    if count is not None:
        assert actual == count, (ident, actual, count)
    out.append({"native_id":ident, "platform":"Ulule", "title":r["title"], "status":status,
                "gross_sponsorships":actual, "numeric_rating_eligible":False,
                "canonical_url":r["canonical_url"], "launch_utc":r["launch_utc"],
                "source_sha256":r["body_sha256"], "evidence":evidence,
                "sources":[r["canonical_url"],r["source_url"],*external]})
(root/"regional-evidence.json").write_text(json.dumps(out,indent=2,ensure_ascii=False)+"\n")

alias_path = root/"alias-candidates.tsv"
pairs = list(csv.reader(alias_path.open(),delimiter="\t"))
ambiguous = {int(row[0]) for row in pairs}
explanation = "Identité distincte non vérifiée dans l’archive: titre ou route proche d’un autre ID natif."
(root/"alias-evidence.json").write_text(json.dumps([
    {"native_id":int(a), "comparison_id":int(b), "matching":match, "dates":[d1,d2],
     "titles":[t1,t2], "status":"unresolved", "reason":explanation}
    for a,b,match,d1,d2,t1,t2 in pairs
],indent=2,ensure_ascii=False)+"\n")
manual = root/"manual.tsv"
original = [line for line in manual.read_text().splitlines() if int(line.split("\t",1)[0]) not in ambiguous]
original.extend(f"{ident}\t0\t-1\thold\t{explanation}" for ident in sorted(ambiguous))
manual.write_text("\n".join(original)+"\n")
