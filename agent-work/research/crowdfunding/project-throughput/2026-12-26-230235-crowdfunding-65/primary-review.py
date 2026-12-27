"""Bind the sampled original Ulule RPG listings to published product evidence."""
import json
from pathlib import Path
import sys
base=Path(sys.argv[1])
rows={r["native_id"]:r for r in map(json.loads,(base/"ulule-sample.ndjson").read_text().splitlines())}
p=rows[2604]
ruling=dict(p,status="excluded_confirmed_local_urban_rpg",
    rule="Original native archival card identifies the French edition. The French publisher lists the core and Don't Lose Your Mind; Evil Hat's released RPG and preview identify Mad City as the setting. The add-on expands nightmares and character powers, with no regional hex product established.",
    scopes={"base":"Mad City urban horror","supplement":"nightmares and powers"},
    sources=["https://www.sycko.fr/article/dryh","https://evilhat.itch.io/dont-rest-your-head","https://grog-web.lutindemer.fr/jeux/don-t-rest-your-head"])
(base/"ulule-primary-decisions.ndjson").write_text(json.dumps(ruling,ensure_ascii=False)+"\n")
held=[
    dict(rows[11377],status="withheld",source="https://grog-web.lutindemer.fr/jeux/wurm/wurm-1ere-edition/voix-des-ancetres-n-1-fr",campaign_corroboration="https://www.bandedessinee.info/La-suite-de-Wurm-le-jeu-de-role-d-Emmanuel-Roudier-est-sur-Ulule",finding="Published first-edition screen and scenario collection, independent of the core book. Contemporary catalog provides scenario summaries with specific sites and tribal events. No regional hex map, hex key, or hex filling rules verified in the material reached."),
    dict(rows[185],status="withheld",finding="Archive pitch alone offers fantasy monsters; original campaign body and the exact role of the miniatures still require corroboration."),
]
(base/"material-checks.json").write_text(json.dumps(held,ensure_ascii=False,indent=2)+"\n")
holds=base/"ulule-holds.ndjson"
holds.write_text("".join(l+"\n" for l in holds.read_text().splitlines() if json.loads(l)["native_id"]!=2604))
