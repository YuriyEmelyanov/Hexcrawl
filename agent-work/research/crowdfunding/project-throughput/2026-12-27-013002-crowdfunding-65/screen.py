"""Generate candidates only when archived offer wording gives a concrete deliverable."""
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
import reconcile

root, before, input_file, output_dir = map(Path, sys.argv[1:5])
_, accepted = reconcile.replay(root, before)
guard = {int(native) for platform, native in accepted if platform == "Kickstarter"}
coverage = root / reconcile.CROWDFUNDING
manifest = coverage / "2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
for part in reconcile.read(manifest)["parts"]:
    guard.update(int(x) for x in reconcile.read(root / part["ref"]).get("Kickstarter", []) if str(x).isdigit())
for file in coverage.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson"):
    guard.update(int(r["native_id"]) for r in reconcile.read(file))
rules = {
    "Recorded or live music": ("music|album|concert|song|disco|track|vinyl|banda|bande sonore|chanson|recording|symphony|choir|quartet|EP|orchestra|gig", "music|album|concert|song|disco|track|vinyl|soundtrack|recording|symphony|choir|quartet|EP|orchestra|record|band|gig"),
    "Film, documentary or stage production": ("film|movie|documentary|theatre|theater|opera|ballet|screenplay|cinema|sitcom|webseries|miniseries|stage|play", "film|movie|documentary|theatre|theater|opera|ballet|screenplay|cinema|sitcom|webseries|mini.series|film festival|stage play|short film|screens?|cast|director|screening|footage|comedy series"),
    "Article, anthology or narrative publication": ("memoir|cookbook|poetry|poems|anthology|autobiograph\w+|novel|biography|magazine|book|publication|newspaper", "memoir|cookbook|poetry|poems|anthology|autobiograph\w+|novel|biography|magazine|book|publication|newspaper|publishing|publish|manuscript|recipes|editorial|writing"),
    "Food or beverage production": ("bakery|baking|salsa|kitchen|gourmet|brew\w+|chocolate|ice cream|coffee|popcorn|honey|soup|tea|wine|foodtruck|restaurant|food|cafe|café|barbecue|bbq", "bakery|baking|salsa|kitchen|gourmet|brew\w+|chocolate|ice cream|coffee|popcorn|honey|soup|tea|wine|food truck|restaurant|food|cafe|café|barbecue|bbq|recipe|catering|chef"),
    "Apparel or made object": ("shoes|footwear|sneakers|clothes|t.shirts?|hat|hoodie|scarf|wallet|bag|bracelet|earrings|necklace|ring|jewelry|candle|socks|bicycle|helmet|watches|sunglasses|perfume|cake|soap|cosmetics|lamp|poster|print|guitars?|photobook|photo.book|calendar|headphones|chargers?|keyboard|bluetooth|chairs?|blanket|bottles?|pen", "footwear|shoes|sneakers|clothing|clothes|apparel|shirts?|hoodies?|hat|scarf|wallet|bag|bracelet|earrings|necklace|ring|jewelry|candle|socks|bicycle|helmet|watches|sunglasses|perfume|fragrance|cake|soap|cosmetics|lamp|poster|art print|guitars?|photography|photo.book|photobook|calendar|headphones|chargers?|keyboard|bluetooth|chairs?|blanket|bottles?|pen"),
    "Local service, arts event or charity": ("exhibition|gallery|tattoo|animal rescue|clinic|dog shelter|endurance|marathon|playground|children.s hospital|museum", "exhibition|gallery|tattoo|animal rescue|clinic|dog shelter|running|runners?|marathon|playground|children.s hospital|museum|adoption|curat\w+|foster|installation"),
}
def expression(pattern):
    return re.compile(r"\b(?:"+pattern+r")\b",re.I)
conflicts = expression(r"rpg\w*|dungeons?|donjons?|hex\w*|fantasy|sci.fi|role\W*play\w*|table\W*top|d20|dnd|d&d|jdr|dice|card game|board game|game\w*|gaming|maps?|sandbox|quests?|campaign setting|expansion|miniatures?|wargam\w*|relaunch\w*|second (?:try|attempt|chance|run|campaign)|retry|reboot|reprint|re.iss[u]?e|part [12]|vol(?:ume)?\.? [12]|bundle|sequel|previous project|patreon|zine|terrain|choose your own|adventure book|interactive|fantastique|jeu de r[oô]le|rulebook|deck")
rules=[(reason,expression(title),expression(pitch)) for reason,(title,pitch) in rules.items()]
counts=Counter()
with gzip.open(input_file,"rt") as source, (output_dir/"ks-candidates.ndjson").open("w") as out:
    for line in source:
        r=json.loads(line)
        title,pitch=r["title"],r["pitch"]
        if int(r["native_id"]) in guard or len(pitch.split())<6 or conflicts.search(" ".join([title,pitch,r.get("profile_blurb","")])):
            continue
        for reason,t,p in rules:
            mt,mp=t.search(title),p.search(pitch)
            if mt and mp:
                r.update(rule=reason,evidence_phrase=[mt.group(),mp.group()])
                print(json.dumps(r,ensure_ascii=False),file=out)
                counts[reason]+=1
                break
print(json.dumps(counts,indent=2))
