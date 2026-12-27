"""Specific published category paired with a concrete creator offer in the archived pitch."""
from collections import Counter
import json
from pathlib import Path
import re
import sys

source,before,out=map(Path,sys.argv[1:4])
used={r["native_id"] for r in map(json.loads,before.open())}
groups=[
    ({"Documentary","Shorts","Narrative Film","Television","Drama","Animation","Webseries","Comedy","Horror"},r"shorts?|film(?:s|ing)?|documentar(?:y|ies)|movie|series|television|tv pilot|animation|animating|animated|filmed|video|screenplay|post.production|cinematograph\w+|cinema|screening|cast and crew|production crew|feature.length|director|shooting|footage|\bcine\b|documentaire|court.métrage|court.metrage|película|cortometraje|websérie|teaser","screen production"),
    ({"Plays","Theater","Performance Art","Musical","Experimental","Performance","Performances","Festivals","Dance","Public Art"},r"choreograph\w*|theatre|theater|dance performance|dancers|stage production|dramaturg\w*|off.broadway|puppetry|puppet show|install(?:ation|ing) art|art installation|perform (?:at|in)|rehears(?:al|e)|dance festival","stage performance or installation"),
    ({"Restaurants","Food Trucks","Vegan","Small Batch","Drinks","Community Gardens","Farms","Farmer's Markets"},r"food|brew(?:er|ery|ing)|beer|restaurant|brunch|baking|cooking|dining|local ingredients|menu|farm(?:ing|ers)?|kitchen|produce|vegetable|coffee|taproom|café|cafe|chef|distill\w*|wine|juice|catering|gourmet|chocolate|pickles|spices|sauce|snack|market|organic","food, drink or farm launch"),
    ({"Jewelry","Candles","Glass","Ceramics","Embroidery","Crochet","Knitting","Quilts","Letterpress","Weaving","Textiles","Couture","Ready-to-wear","Childrenswear","Pet Fashion","Footwear"},r"bracelet|earrings|pendant|necklace|jewellery|jewelry|rings|ceramic|pottery|porcelain|glass|wax|candle|thread|textile|cotton|knit|crochet|embroider|clothing|fashion|dress|wear|shoes|heel|sneaker|footwear|fabric|linen|organic|stitch|weav|loom|hand.?made|artisan|quilt|socks|leather|garment|gloves|scarf|denim","specific textile or craft product"),
    ({"Children's Books","Nonfiction","Fiction","Cookbooks","Photobooks","Periodicals","Art Books","Academic","Poetry","Literary Journals"},r"book|nonfiction|cookbook|photobook|poetry|poems|magazine|novel|memoir|biography|autobiography|publication|newspaper|journal|recueil|roman|livre|revue|libro|libri|raccolta|buch|Kinderbuch|Dokumentation","publication"),
    ({"Audio","Radio & Podcasts","Music Videos","Classical Music","Electronic Music","Jazz","Pop","Hip-Hop","Rock","Indie Rock","Country & Folk","Metal","Punk","Latin","R&B","Blues","World Music","Chiptune"},r"studio|album|music|recording|recorded|record|vinyl|song|track|single|EP|concert|tour|release|podcast|broadcast|radio|streaming radio|soundtrack|disco|canción|música|musique|clip|orchestra|drums|guitarist","music or audio production"),
    ({"Gadgets","Hardware","Wearables","DIY Electronics","Fabrication Tools","Camera Equipment","Accessories","Product Design"},r"stainless steel|fabric|titanium|aluminium|aluminum|silicone|polymer|wool|cotton|leather|ceramic|wooden|plastic|electronics|Bluetooth|USB|copper|glass|sensors?|touchscreen|wristwatch|wallet|laundry|tool|apparel|glasses|shoes|bottles?|sunglasses|perfume|makeup|lightbulb|furniture|skincare|lighting|necklace|bracelet|pendant|knife|sneakers|lamps?|guitars?|socks|backpack|coats?|jackets?|headphones|raincoat|drill|battery|earbuds|sanitizer|hinge|bicycle|helmet|travel mug","manufactured item"),
]
def rx(p):
    return re.compile(r"\b(?:"+p+r")\b",re.I)
protect=rx(r"5e|5th edition|fifth edition|d20|DCC|DND|OSR|Pathfinder|Shadowdark|Mausritter|M[oö]rk Borg|Cthulhu|hex\w*|map\w*|terrain|world.?build\w*|dungeons?|RPG\w*|TTRPG\w*|JDR|dice|table.?top|role.?play\w*|games?|gaming|rulesets?|rulebooks?|miniatures?|GM screen|game master|boardgame|adventures?|choose your own|players?|interactive|immersive|fictional campaign|scenarios?|sessions?|fantasy|sci.fi|lore|franchise|monster|bestiary|deck of cards|gamebook|escape room|LARP|joueurs?|jeux?|jouer|Wimmelbild|dado|polyhedral|start a campaign|reprint|re.iss[u]?e|re.release|relaunch|retry|back on kickstarter|(?:part|chapter|volume|book|number|vol)\.?\s+(?:2|3|ii|iii)")
action=rx(r"i.m|we.re|i am|we are|i want|we want|we will|i will|help|support|back(?:ers)?|fund\w*|rais\w*|start\w*|open\w*|creat\w*|mak\w*|first|our|my|this|produc\w*|releas\w*|new|publish\w*|print\w*|build\w*|manufactur\w*|design\w*|bring\w*|introduc\w*|offer\w*|pre.order\w*|made|launch\w*|debut|record\w*|financer|réaliser|producir|publicar|ayuda|projet|projekt|premier|première")
spec={cat:(rx(p),kind) for cats,p,kind in groups for cat in cats}
counts=Counter()
with source.open() as f, out.open("w") as w:
    for row in map(json.loads,f):
        t,p=row["title"],row["pitch"]
        if row["native_id"] in used or row.get("subcategory") not in spec or len(p.split())<6:
            continue
        if protect.search(" ".join([t,p,row.get("profile_blurb","")])):
            continue
        pattern,kind=spec[row["subcategory"]]
        m=pattern.search(p)
        if not m or not action.search(t+" "+p):
            continue
        row.update(status="excluded_explicit_non_target_offer",rule=kind,evidence_phrase=m.group(),corroborating_category=row["subcategory"])
        print(json.dumps(row,ensure_ascii=False),file=w)
        counts[row["subcategory"]]+=1
print(json.dumps(counts,ensure_ascii=False,indent=2))
