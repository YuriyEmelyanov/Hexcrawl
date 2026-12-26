"""Use original creator pitch as evidence, corroborated by the archive subcategory."""
import gzip, json, re, sys
from collections import Counter
from pathlib import Path
import reconcile

SENSITIVE = re.compile(r"\b(?:hex\w*|table.?top|dungeons?|dragons?|fantas\w*|role.?play\w*|rpg\w*|board.?games?|card.?games?|ttrpg|d&d|dice|miniatures?|wargam\w*|cartograph\w*|worldbuild\w*|roleplaying|playtest|quests?|sandbox|add.ons?|stretch goals?|supplements?|bundles?|zines?|rulebook|sourcebook|canceled|cancelled|relaunch\w*|second attempt)\b",re.I)
RULES = [
 ("Real restaurant or kitchen",r"Restaurants|Food Trucks|Food|Vegan|Small Batch|Community",r"menu|food truck|restaurant|chef|brunch|lunch|pastry|catering|bakery|pizza|barbecue|kitchen|bistro|burger|coffee shop|tea room|sandwich|cupcake"),
 ("Commercial fashion or wearable product",r"Fashion|Accessories|Apparel|Ready-to-wear|Footwear|Jewelry|Textiles",r"wear|worn|apparel|necklace|jewelry|earrings|shoes|cotton|clothes|clothing|fashion|boots|denim|hoodies?|leather|shirts?|swimwear|jeans|watches|sunglasses|bracelet|backpack|sneakers"),
 ("Brewed or farmed consumable",r"Drinks|Drink|Small Batch|Farms|Food|Vegan|Bacon",r"brewery|brewing|microbrew|ferment|vineyard|wine|brew|oats|bottle|cheese|meat|organic farm|farmers market|grow vegetables|jam|spices|sourdough|chocolates?|juice|roast|coffee|beer|cider|granola|tea|sauce|snack|cookies"),
 ("Audiovisual production",r"Documentary|Film & Video|Shorts|Narrative|Webseries|Animation|Television|Movie Theaters",r"producer|documentary|camera|film|cinema|episodes|actress|cast and crew|short movie|filming|screenings?|feature.length|director|cinematograph\w*|screenplay|animation|filmed"),
 ("Music production or performance",r"Music|Indie Rock|Rock|Pop|Country & Folk|Hip-Hop|Jazz|Blues|Classical Music|Metal|Electronic Music|World Music|Faith|Audio|Punk|R&B|Gospel",r"songs?|tracks?|album|studio|recording|compos\w*|music video|guitar\w*|percussion|violin|vinyl|symphony|choir|orchestra|pianist|instrumental|singer|vocalist|music festival|concert"),
 ("Live arts production",r"Dance|Opera|Musical|Plays|Theater|Performance Art|Classical Music",r"danc\w*|choreograph\w*|ballet|ensemble|orchestra|stage|theat\w*|recital|musical|playwright|actors|performers|opera|performances"),
 ("Ceramic or photographic craft",r"Ceramics|Pottery|Photobooks|Photography|Glass|Quilts|Weaving",r"pottery|ceramic\w*|porcelain|kiln|stoneware|photograph\w*|prints?|weaving|woven|handloom|fused glass|glassblower|quilts?"),
]
RULES=[(label,re.compile(cat,re.I),re.compile(r"\b(?:"+term+r")\b",re.I)) for label,cat,term in RULES]
repo,before,archive,output=map(Path,sys.argv[1:5])
_, accepted=reconcile.replay(repo,before)
guard={str(native) for platform,native in accepted if platform=="Kickstarter"}
root=repo/reconcile.CROWDFUNDING
manifest=root/"2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
for part in reconcile.read(manifest)["parts"]:
    guard.update(str(x) for x in reconcile.read(repo/part["ref"]).get("Kickstarter",[]))
for path in root.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson"):
    guard.update(str(row["native_id"]) for row in reconcile.read(path))
counts=Counter()
with gzip.open(archive,"rt") as source, output.open("w") as out:
    for line in source:
        row=json.loads(line)
        title,pitch,tag=row["title"],row["pitch"],row["subcategory"]
        if str(row["native_id"]) in guard or SENSITIVE.search(title+" "+pitch):
            continue
        if not title or len(pitch.split())<10:
            continue
        for label,cat,term in RULES:
            if not cat.fullmatch(tag.strip()):
                continue
            t=term.search(title)
            hits=list(term.finditer(pitch))
            evidence={m.group().lower() for m in hits}
            if not hits or not(t or len(evidence)>=2):
                continue
            row.update(status="excluded_explicit_non_target_offer",rule=label,offer_locators={"title":t.group() if t else None,"pitch":sorted(evidence)})
            print(json.dumps(row,ensure_ascii=True),file=out)
            counts[label]+=1
            break
print(json.dumps(counts,indent=2))
