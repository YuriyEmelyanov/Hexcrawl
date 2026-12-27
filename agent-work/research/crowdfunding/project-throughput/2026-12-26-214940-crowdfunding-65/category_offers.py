"""Use original creator pitch as evidence, corroborated by the archive subcategory."""
import gzip, json, re, sys
from collections import Counter
from pathlib import Path
import reconcile

SENSITIVE = re.compile(r"\b(?:hex\w*|table.?top|dungeons?|dragons?|fantas\w*|role.?play\w*|rpg\w*|board.?games?|card.?games?|ttrpg|d&d|dice|miniatures?|wargam\w*|cartograph\w*|worldbuild\w*|roleplaying|playtest|quests?|sandbox|add.ons?|stretch goals?|supplements?|bundles?|zines?|rulebook|sourcebook|canceled|cancelled|relaunch\w*|second attempt)\b",re.I)
RULES = [
 ("Real-world venue and public space",r"Community|Spaces|Art|Places|Education|Public Art|Farms|Food|Theater|Events",r"renovat\w*|playground|skatepark|garden|community center|classroom|school|build\w*|new space|studio|brick.and.mortar|library|gallery|venue|community center|fields?"),
 ("Animal rescue or medical fundraising",r"Community|Projects|Farms|Food|Public Art|Web|Animals|Documentary",r"animal rescue|pet rescue|shelter dogs?|cat shelter|wildlife shelter|animal sanctuary|veterinary|vet bills?|foster dogs?|save (?:the |our |a )?(?:dogs?|cats?|animals?)|vaccinat\w*|wheelchairs?|dental care|physical therapy|prosthetics?|medical bills?|cancer treatment|medical equipment"),
 ("Named craft series",r"Metalworking|Jewelry|Woodworking|DIY|Printing|Illustration|Sculpture|Crafts|Art|Textiles|Ceramics|Pottery|Glass|Quilts|Weaving",r"handcraft\w*|hand.made|woodwork\w*|wooden|furniture|kiln|glass\w*|jewelry|rings|pendants?|necklaces?|pottery|porcelain|coffee mugs?|lathe|carv\w*|weld\w*|potter\w*|custom (?:prints?|cups?|earrings?|signs?)|woven|handloom|fused glass|glassblower|quilts?"),
 ("Nonfiction recipes, recipes ebook and tangible book project",r"Art Books|Nonfiction|Publishing|Journalism|Food|Cookbooks|Children.s Books|Photobooks|Photography",r"recipes?|cookbook|meal plan|food photography|vegetarian cooking|gluten.free cooking|wildlife photogra\w*|architecture photographs|autobiograph\w*|family memoirs?|cancer memoir|educational book|school textbooks?|workbook|coloring book|colouring book"),
 ("Personal and business service",r"Technology|Web|Software|Apps|Community",r"bookings?|healthcare|clinic|hospital|appointments?|patients?|physicians?|doctors?|job search|job seeker|find jobs|recruit\w*|mortgage|property listings|homeowners|plumbers?|pest control|car rentals?|dog walk\w*|meal delivery|find a babysitter|classroom|students?|school pick.up|garden irrigation|solar installation|language learn\w*|translation"),
 ("Concrete electronic device and automotive accessory",r"Product Design|Gadgets|Hardware|Technology|Rides|Wearables|Accessories",r"batter\w*|dashboard|tire pressure|car accessories|car seats?|lumbar support|automotive|motorcycle tires|spark plugs|trailers?|USB|doorbell|air purifi\w*|air filtra\w*|shower\w*|coffee grinders?|washing machines?|kitchen scales?|vacuum cleaners?|light bulbs?|medical monitors?|bluetooth headphones|thermal camera|action camera|mobile charging"),
 ("Actual clothing deliverable",r"Fashion|Accessories|Apparel|Ready-to-wear|Footwear|Product Design|Crafts|Textiles|Illustration|DIY|Graphic Design|Printing|Design",r"organic cotton|merino wool|t.shirts?|tees|sweatshirts?|tank tops?|hoodies?|leather jackets?|wallets?|handbags?|briefcases?|belts?|backpacks?|swimwear|underwear|socks|ties|boot[s]?"),
 ("Actual artistic recording or performance",r"Music|Indie Rock|Rock|Pop|Country & Folk|Hip-Hop|Jazz|Blues|Classical Music|Metal|Electronic Music|World Music|Faith|Audio|Punk|R&B|Gospel|Film & Video|Shorts|Events|Documentary|Webseries|Narrative|Dance|Theater|Performance Art",r"recording|recorded|record label|guitar|studio|mixing|mastering|vinyl|recording songs|drum\w*|sheet music|concert|interviews?|filming|filmmaker|director|cinematograph\w*|actor|actress|cast|choreograph\w*|dancer|performance|show|script|screening")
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
        if row["launch_utc"][:4]>"2018" or not title or len(pitch.split())<12:
            continue
        for label,cat,term in RULES:
            if not cat.fullmatch(tag.strip()):
                continue
            t=term.search(title)
            hits=list(term.finditer(pitch))
            evidence={m.group().lower() for m in hits}
            if not hits or not(t and len(evidence)>=2):
                continue
            row.update(status="excluded_explicit_non_target_offer",rule=label,offer_locators={"title":t.group() if t else None,"pitch":sorted(evidence)})
            print(json.dumps(row,ensure_ascii=True),file=out)
            counts[label]+=1
            break
print(json.dumps(counts,indent=2))
