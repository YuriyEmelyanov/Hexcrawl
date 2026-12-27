"""Find archived bids with corroborated, explicit deliverables outside the regional hexcrawl scope."""
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata
from collections import Counter
import reconcile

PATTERNS = {
    "Recorded music": (
        r"album|vinyl|EP|music video|debut record|studio album|full.length record",
        r"album|vinyl|EP|music video|debut record|studio album|full.length record",
        r"songs?|tracks?|rock|jazz|acoustic|guitar|recording|band|musicians?|music|studio|singer|release|songwriter|producer|orchestra",
    ),
    "Screen production": (
        r"film|documentary|cinema|short movie|web series",
        r"short film|feature film|independent film|thesis film|student film|feature.length film|animated short|documentary|short movie|web series",
        r"film|cast|crew|director|cinematographer|actor|shoot|filmmaker|production|screening|story|documentary|post.production",
    ),
    "Food or shop": (
        r"bakery|food truck|brewery|restaurant|coffee shop|tea shop|ice cream|roastery|coffee roaster|pizzeria|food cart",
        r"bakery|food trucks?|brewery|restaurants?|coffee shop|tea shop|ice cream parlou?r|roastery|coffee roaster|pizzeria|food cart",
        r"food|beans|coffee|pastry|pizza|open|launch|expand|start|first|local|community|customers|business|bread|cafe|bake|beer|cooking|kitchen|shop|recipe",
    ),
    "Physical kitchen or household equipment": (
        r"coffee maker|coffee grinder|kettle|toaster|knife sharpener|pizza oven|hair dryer|vacuum cleaner|plant pot|watering system|beer tap|toothbrush|desk lamp|bread knife|cutting board|water bottle|shower head|knife block|tea infuser|dog leash|dog collar|dog bed|drinking cup|pet feeder|espresso machine|soap dispenser|bath towel|bicycle rack|bike rack|bicycle helmet",
        r"coffee maker|coffee grinder|kettle|toaster|knife sharpener|pizza oven|hair dryer|vacuum cleaner|plant pot|watering system|beer tap|toothbrush|desk lamp|bread knife|cutting board|water bottle|shower head|knife block|tea infuser|dog leash|dog collar|dog bed|drinking cup|pet feeder|espresso machine|soap dispenser|bath towel|bicycle rack|bike rack|bicycle helmet",
        r"designed|portable|prototype|lightweight|foldable|automatic|electric|better|product|handmade|durable|adjustable|aluminum|steel|reusable|kitchen|wood|leather|plastic|rechargeable|washable|innovative|modern",
    ),
    "Sport or fitness equipment": (
        r"skateboard|bicycle|bike|golf club|hiking boots|bicycle seat|yoga mat|sports bra|fitness tracker",
        r"skateboard|bicycle|bike|golf club|hiking boots|bicycle seat|yoga mat|sports bra|fitness tracker",
        r"cycling|bicycle wheel|bike wheel|tires|pedals|exercise|training|workout|fitness|ride|gear|traction|material|outdoor|athletic|designed|aluminum|riders|deck construction",
    ),
    "Garments and personal accessories": (
        r"t.shirts?|hoodies?|jewell?ery|earrings|socks|handbags?|wallets?|sweatshirts?|backpacks?|swimwear|jeans",
        r"t.shirts?|hoodies?|jewell?ery|earrings|socks|handbags?|wallets?|sweatshirts?|backpacks?|swimwear|jeans",
        r"cotton|wool|linen|leather|silver|gold|hemp|textile|handmade|sustainable|design|garments?|apparel|wear|shirts|tops|fashion|soft|lightweight|sizes|printed|premium|recycled|fabric",
    ),
    "Primary literary work or cookbook": (
        r"cookbook|recipe book|memoir|autobiography|book of poems|poetry collection",
        r"cookbook|recipe book|memoir|autobiography|book of poems|poetry collection",
        r"recipes|baking|writing|written|publish|publication|print|family|life|journey|poems|poetry|kitchen|cooking",
    ),
    "Staged performance": (
        r"ballet|dance performance|dance festival|stage play|stage production|theatre production|theater production|dance recital",
        r"ballet|dance performance|dance festival|stage play|stage production|theatre production|theater production|dance recital",
        r"stage|dancers|choreography|dance|performance|performers|audience|theatre|theater|festival|ballet",
    ),
}
def rx(text):
    return re.compile(r"\b(?:"+text+r")s?\b",re.I)

PATTERNS = {label: tuple(map(rx, terms)) for label,terms in PATTERNS.items()}
HOLD = rx(
    r"rpg\w*|ttrpg\w*|role.?play\w*|dnd|d20|jdr|table.?top|wargam\w*|gaming|games?|"
    r"hex\w*|maps?|mapping|cartograph\w*|atlas|cards?|decks?|miniatures?|figurines?|dungeons?|"
    r"dragons?|fantas\w*|quests?|worldbuild\w*|rulebooks?|scenarios?|sandbox|zines?|expansions?|"
    r"stretch goals?|add.ons?|supplements?|bundles?|accessor\w* for games?|inspired by|based on|"
    r"companion|cross.over|franchise|includes? a book|relaunch\w*|re.launch\w*|rerun|retry|reboot|"
    r"resubmit\w*|second attempt|cancelled|canceled|relanc\w*|previous campaign|updated campaign|"
    r"lore|universe|campaign setting|multiple rewards|collectors? edition|new edition|returns?|"
    r"second campaign|try again|version 2|second printing|2nd edition|take two|new campaign"
)

def classify(row):
    title,pitch=(unicodedata.normalize("NFC",row[k]) for k in ("title","pitch"))
    if HOLD.search(" ".join((title,pitch,row.get("profile_blurb","") or ""))) or len(pitch.split())<10:
        return None
    matches=[]
    for label,(title_ref,pitch_ref,spec_ref) in PATTERNS.items():
        name=title_ref.search(title)
        offer=pitch_ref.search(pitch)
        if name is None or offer is None:
            continue
        detail=spec_ref.search(pitch[:offer.start()]+" "+pitch[offer.end():])
        if detail is not None:
            matches.append((label,name.group(),offer.group(),detail.group()))
    return matches[0] if len(matches)==1 else None

def main():
    repo,before,archive,output=map(Path,sys.argv[1:5])
    _,accepted=reconcile.replay(repo,before)
    root=repo/reconcile.CROWDFUNDING
    guard={int(native) for platform,native in accepted if platform=="Kickstarter"}
    extra=root/"2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
    for part in reconcile.read(extra)["parts"]:
        guard.update(int(x) for x in reconcile.read(repo/part["ref"]).get("Kickstarter",[]) if str(x).isdigit())
    for path in root.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson"):
        guard.update(int(r["native_id"]) for r in reconcile.read(path))
    counts=Counter()
    with gzip.open(archive,"rt") as source, output.open("w") as out:
        for line in source:
            row=json.loads(line)
            if int(row["native_id"]) in guard:
                continue
            result=classify(row)
            if result is None:
                continue
            label,title,offer,detail=result
            row.update(status="excluded_explicit_non_target_offer",rule=label,
                       offer_locators={"title":title,"pitch_offer":offer,"pitch_detail":detail})
            counts[(label,row["launch_utc"][:4]<="2018")]+=1
            print(json.dumps(row,ensure_ascii=False),file=out)
    print(json.dumps({f'{label}, {"2010–2018" if early else "2019–2026"}':n for (label,early),n in counts.items()},ensure_ascii=False))

if __name__=="__main__":
    main()
