"""Preserve particular scope checks and remove unresolved native alias pairs."""
import csv
import json
from pathlib import Path

root = Path(__file__).parent
notes = {
    222231: ("hold", "Two supplements for Dungeon of Fitness. The publisher describes dietary trials and meditation exercises. The operation of the regional map, if any, has not been verified.",
             ["https://www.dungeonoffitness.com/les-deux-fours-le-repos-du-roi"]),
    86793: ("excluded", "The author's campaign identifies a battle-royale board game. The play aid confirms die movement, attacks and last-player survival on a shrinking board.",
             ["https://vincentetmisterlou.wordpress.com/wp-content/uploads/2021/10/tsunami-island-battle-royale-aide-de-jeu.pdf#page=1", "https://boardgamegeek.com/boardgame/300532/tsunami-island-battle-royale"]),
    198006: ("excluded", "The creator confirms a published board game and local trivia cards. The contemporaneous walkthrough reports tokens moving between predetermined sites on quiz draws.",
             ["https://fr.linkedin.com/posts/anthony-calvayrac-b6a37a229_lancement-officiel-du-jeu-vizit-%C3%A0-lespace-activity-7388937605733728256-IQcm", "https://www.ladepeche.fr/2025/01/04/vizit-le-jeu-qui-fait-decouvrir-le-tarn-12426291.php"]),
}
frames = {item["native_id"]:item for line in (root/"captures-snapshot.ndjson").open() if (item:=json.loads(line))}
out=[]
for ident,(status,detail,external) in notes.items():
    record=frames[ident]
    out.append({"native_id":ident,"title":record["title"],"platform":"Ulule",
                "canonical_url":record["canonical_url"],"source_sha256":record["body_sha256"],
                "launch_utc":record["launch_utc"],"status":status,"numeric_rating_eligible":False,
                "gross_sponsorships":record["supporters_count"],"evidence":detail,
                "sources":[record["canonical_url"],record["source_url"],*external]})
(root/"regional-evidence.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
pairs = list(csv.reader((root/"alias-candidates.tsv").open(),delimiter="\t"))
holds = {int(row[0]) for row in pairs}
reason = "Campagnes d’identité proche dans l’archive; confirmer les opérations et les périodes distinctes."
(root/"alias-evidence.json").write_text(json.dumps([
    {"native_id":int(a),"related_native_id":int(b),"match":kind,"dates":[d1,d2],"titles":[t1,t2],
     "status":"hold","reason":reason} for a,b,kind,d1,d2,t1,t2 in pairs
],ensure_ascii=False,indent=2)+"\n")
manual = root/"manual.tsv"
items = [line for line in manual.read_text().splitlines() if int(line.split("\t",1)[0]) not in holds]
items.extend(f"{ident}\t0\t-1\thold\t{reason}" for ident in sorted(holds))
manual.write_text("\n".join(items)+"\n")
