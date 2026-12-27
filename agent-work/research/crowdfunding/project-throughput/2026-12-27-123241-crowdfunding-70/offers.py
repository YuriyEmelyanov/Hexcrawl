"""Credit identifiable Kickstarter offers with affirmative format and operational evidence."""
import json
from collections import Counter
import random
import re
import sys
import unicodedata
from pathlib import Path

source, output, qa = map(Path, sys.argv[1:4])

def rx(value):
    return re.compile(r"\b(?:"+value+r")\b",re.I)

def norm(text):
    return " ".join(unicodedata.normalize("NFKC",text).split())

scope = rx(
    r"hex(?:es|esque|agonal|crawl\w*|grid\w*|map\w*|plor\w*)?|point.?crawl|maps?|"
    r"cartograph\w*|terrain|wilderness (?:travel|explor\w*)|sandbox campaign|"
    r"regional (?:game|travel|map\w*|explor\w*)|west marches|"
    r"role.?play\w*|table.?top|jdr|rollenspiel|dungeons?|dnd|d&d|5e|d20|"
    r"shadowdark|pathfinder|mausritter|old.school essentials|"
    r"rulebooks?|campaign setting|adventure modules?|gm screen|dice|miniatures?|"
    r"game masters?|supplement for|setting guide|choose your own|"
    r"print.and.play|live action|physical edition|board game adaptation|"
    r"our previous campaign|relaunch\w*|reboot|reprint\w*|reissue|kickstarter exclusive conversion"
)
game_risk = rx(r"games?|gaming|gameplay|gamif\w*|players?|rpg\w*|ttrpg\w*|companion rules|interactive story")
digital = rx(
    r"steam|xbox|playstation|ps[345]|nintendo switch|windows and mac|pc game|video game|"
    r"videogame|computer game|downloadable game|mobile game|android|ios|"
    r"unity engine|unreal engine|gamemaker studio|rpg maker|godot|"
    r"pixel art (?:platformer|game)|side.scrolling|retro platformer|metroidvania|"
    r"character sprites?|visual novel (?:engine|game)|vr headset|virtual reality game|"
    r"sprite based|online multiplayer|massively multiplayer|mmo|mmorpg|"
    r"2d (?:platformer|shooter|video game|adventure game)|3d (?:platformer|shooter|video game)"
)
digital_use = rx(
    r"video game|video gaming|pc game|computer game|gameplay|play(?:able|ing)?|"
    r"platformer|side.scrolling|shooter|mmorpg|mmo|roguelike|"
    r"visual novel|multiplayer|metroidvania|cutscenes?|save files?|"
    r"unlock levels?|game levels?|boss fights?|battle royale|"
    r"pixel art|screenshots?|sound effects|mobile device|game engine"
)
digital_mixed = rx(
    r"board games?|card games?|party games?|physical games?|"
    r"ttrpg\w*|pen.and.paper|actual play|competition|convention|"
    r"collectors? guide|book about|documentar\w*|gaming cases?|game bags?|"
    r"porting a board game|maps?|hex\w*|physical rewards for tabletop|"
    r"adventures for your group|play in person"
)
deliver = rx(
    r"creat\w*|build\w*|practic\w*|install\w*|deliver\w*|manufactur\w*|"
    r"support\w*|develop\w*|publish\w*|print\w*|"
    r"launch\w*|fund\w*|replac\w*|fix\w*|upgrade\w*|shipp?\w*|"
    r"design\w*|make|making|made|renovat\w*|open\w*|buy\w*|"
    r"sew\w*|wear\w*|wash\w*|travel\w*|take\w*|charg\w*|"
    r"order\w*|back\w*|transmit\w*|organis\w*|organiz\w*|"
    r"recycl\w*|start\w*|preserv\w*|record\w*|perform\w*|rehears\w*|"
    r"mix\w*|master\w*|produc\w*|edit\w*|film\w*|shoot\w*|"
    r"release\w*|sing\w*|written|read\w*|writ\w*|compil\w*|"
    r"paint\w*|illustr\w*|collect\w*|animat\w*|view\w*|"
    r"train\w*|cook\w*|bak\w*|prepar\w*|adopt\w*|"
    r"introduc\w*|hand.made|handcrafted|assembled|lightweight|waterproof|"
    r"adjustable|portable|printing|signed|reusable|flavoured|flavored"
)
groups = [
 ("precision manufacturing or consumer goods",r"shoe insole|orthotic insole|barefoot shoe|hiking shoe|"
  r"skateboard decks?|electric skateboard|bicycle frames?|bike pedal|bike saddle|"
  r"bicycle lights?|motorcycle mount|universal car mount|magnetic car mount|"
  r"vent mount|dashboard mounts?|bicycle computer|golf club|golf bag|golf grips?|"
  r"glasses frames?|reading glasses|polarized lenses|prescription lens|"
  r"shaving brush|safety razor|straight razor|toothpaste tablets|"
  r"electric toothbrush|oral hygiene kit|desk pad|mechanical pencil|fountain pen ink|"
  r"pocket notebook|writing journal|pocket tool|titanium tool|wristwatch|mechanical watch|"
  r"pocket watch|smartwatch band|watch strap|watch case|leather wallet|"
  r"front pocket wallet|stainless steel knife|kitchen knife|chef knife|chef.s knife|"
  r"pocket knife|folding knife|camping knife|barista tools?|coffee dripper|espresso maker|"
  r"espresso tamper|coffee mug|wine glass|whiskey glass|kitchen gloves?|"
  r"oven mitt|table linens?|baking mat|baking tray|loaf pan|cooking pan|"
  r"cooking pot|cooking utensil|composting bin|storage containers?|potting soil|"
  r"shoe storage|plant hanger|planter box|shoe bag|gym towel|beach towels?|"
  r"sleepwear|hoodies?|leather jackets?|rain jacket|winter jacket|heated jacket|"
  r"thermal base layer|dress shirts?|sports bra|cycling jersey|cycling shorts|"
  r"costume jewellery|ear studs|ear cuffs|enamel pins?|embroidered patches?|"
  r"charms and stickers|lapel pins?|soft enamel|hard enamel|pocket plush|plush toys?|"
  r"handmade ceramics|tea cup|handcrafted ceramics|watercolor paints?|colored pencils?|"
  r"ceramic bowls?|watercolor brushes?|makeup palette|nail polish|nail wraps?|"
  r"face cream|moisturizing cream|face serum|hair care products?|cosmetic applicator",
  r"steel|titanium|aluminium|aluminum|silicone|polyester|fabric|cotton|leather|"
  r"brass|copper|wood|ceramic|canvas|printed|embroidery|recycled|recyclable|"
  r"reusable|lightweight|portable|foldable|folding|machined|durable|"
  r"handmade|handcrafted|washable|adjustable|magnetic|rechargeable|waterproof|"
  r"battery|organic|sustainable|comfort|durability|tailored|embossed|"
  r"knit|hand.sewn|bpa.free|temperature|hand painted|with pocket"),
 ("electrical or technical instrument",r"spectrum analyzer|microcontroller|prototyping board|"
  r"circuit boards?|led driver|led panel|led strips?|film camera|camera gimbal|"
  r"camera dolly|camera stabilizer|digital camera|camera bag|camera mount|"
  r"camera lens|lens cap|lens adapter|camera adapter|drone frame|drone camera|"
  r"speaker system|stereo amplifier|audio amplifier|bass amplifier|"
  r"noise cancelling|noise.canceling headphones|conductive headphones|"
  r"power inverter|switching power supply|home energy monitor|battery charger|"
  r"solar panels?|solar batteries?|solar powered device|energy storage|"
  r"air quality sensor|temperature probes?|water quality monitor|gps trackers?|"
  r"wireless charger|wireless keyboard|computer keyboard|mechanical keyboard|"
  r"digital piano|digital recorder|portable projector|motion sensor|3d scanner|"
  r"3d printers?|laser engraver|cnc machine|laser cutter|usb drive|usb memory|"
  r"usb.c hub|computer mouse|touchscreen display|wireless display adapter",
  r"circuit|sensor|wireless|wired|resistor|software|connect\w*|battery|"
  r"usb|charge\w*|led|bluetooth|wifi|wi.fi|app|controller|voltage|"
  r"portable|monitor\w*|control\w*|electron\w*|industrial|modular|"
  r"powered|drive|digital|manual focus|optic\w*|camera|capture\w*"),
 ("fixed music, performance or film",r"album|vinyl pressing|vinyl release|"
  r"orchestral recording|jazz concert|concert tour|dance performance|"
  r"stage performance|theatre production|theater production|choral performance|"
  r"choir concert|string quartet|musical production|improv show|musical theatre|"
  r"theatre festival|film festival|film premiere|documentary|"
  r"short film|feature film|indie film|short documentary|web series|"
  r"animated short|stop frame animation|stop motion film|"
  r"music video|podcast interviews|radio programme|radio program|"
  r"sound installation|site.specific performance|photographic exhibition",
  r"song\w*|music\w*|record\w*|rehears\w*|band|concert|tour\w*|"
  r"cinema|stage|singer\w*|director\w*|cinematograph\w*|"
  r"festivals?|premiere|albums?|episodes?|post.production|"
  r"screen\w*|studio time|interviews?|danc\w*|vocals?|art prints?|"
  r"lead actors?|filming|film school|radio|orchestra|mixing"),
 ("fixed book or picture publication",r"hardcover novels?|short story collection|"
  r"historical fiction|historical novel|mystery novel|romance novels?|"
  r"comic book|graphic memoir|graphic novels?|manga volumes?|illustrated book|"
  r"childrens? picture book|children.s book|"
  r"chapter book|picture books?|literary magazine|poetry collection|"
  r"poetry journal|poetry chapbook|cookbooks?|narrative memoir|travel memoir|"
  r"travel journals?|biography|autobiography|historical biography|"
  r"photo books?|photobooks?|photographic books?|family recipe book|"
  r"music textbooks?|school workbook|instructional workbook|handwriting workbook|"
  r"illustrated monograph|spiritual devotional book|hymnal|artist monograph",
  r"book|author|print\w*|readers?|pages?|published|publication|"
  r"artwork|paperback|hardback|hardcover|chapters?|pen and ink|"
  r"writer\w*|press run|illustrat\w*|memoir|poem\w*|"
  r"comic\w*|photo\w*|portraits?|education\w*|recip\w*|"
  r"classroom|literary|novel|fiction|bookstore|audiobook"),
 ("retail food or agriculture",r"cakes?|dessert bar|food trucks?|food trailers?|"
  r"micro.brewery|craft beer|beer brewing|tap room|coffee roastery|"
  r"gourmet food|coffee shop|tea shop|farmers market|"
  r"plant.based food|free.range eggs|urban farm|barbecue sauce|"
  r"organic vegetables|organic farm|sourdough bread|"
  r"cold brew coffee|roasted coffee|coffee beans|"
  r"artisan bakery|baking mixes?|bakeries|gluten.free bakery|"
  r"vegan restaurant|vegetarian restaurant|homemade pasta|pop.up restaurant|"
  r"pizza oven|pizzeria|food packaging|beekeeping project|beehive kit|"
  r"local cheese|goat cheese|dairy products?|fruit preserves?|"
  r"fruit jams?|kombucha|frozen yogurt|ice cream parlor|sausage rolls?|"
  r"bottled beverage|protein bars?|confectionery",
  r"seasonal|local|food|kitchen|produce|milk|recipes?|"
  r"ingredients?|artisan|grow\w*|farm\w*|beer|taproom|"
  r"chocolat\w*|cook\w*|chef\w*|restaurant|handmade|"
  r"veg\w*|bread|bottl\w*|sweet\w*|flavou?r\w*|"
  r"nutritio\w*|diet\w*|yogh?urt|serv\w*|drink\w*"),
 ("software for identified non-game work",r"job search|job seekers|"
  r"wallet payments|expense tracking|track expenses|invoice automation|"
  r"tax returns|bookkeeping|medical appointments|doctor appointments|"
  r"telemedicine|patient records|calorie tracker|calorie counting|"
  r"workout tracking|fitness tracker|fitness app|exercise routines?|"
  r"language learning|learn english|learn spanish|learn french|"
  r"learn japanese|practice languages|photo management|"
  r"video editing|thumbnail editor|document sharing|file sharing|"
  r"online booking|book a table|rental bookings?|parking payment|"
  r"rental property|real estate listings|local retailers|"
  r"e.commerce site|online retail|second.hand shopping|"
  r"dating app|dating platform|pet adoption|"
  r"dog owners|dog walking|pet walking|grocery delivery|food ordering|"
  r"restaurant delivery|food waste|parcel tracking|freight tracking",
  r"app\w*|platform|service|marketplace|website|desktop|"
  r"online|mobile|web|dashboard|software|"
  r"ios|android|booking interface|technical service|"
  r"cloud|browser|technology|server"),
 ("physical community, sporting or public project",r"animal shelter|"
  r"animal rescue|wildlife sanctuary|litter cleanup|beach cleanup|"
  r"river cleanup|planting trees|school playground|public playground|"
  r"community swimming pool|public pool|skate park|skatepark|"
  r"public garden|community gardens?|community centers?|"
  r"community centres?|public library|community library|"
  r"school library|school repairs?|community kitchen|"
  r"public kitchen|food pantry|food bank|homeless shelter|"
  r"habitat restoration|church roof|renovate our church|"
  r"restoration of the church|disabled veterans|support local veterans|"
  r"championship swimming|swim team|dance school|dance studio|"
  r"rehearsal room|community cinema|community radio|wheelchair access|"
  r"adapted bicycles?|adaptive bicycles?|water wells?|clean water supply",
  r"local|institution|neighborhood|neighbourhood|school|"
  r"community|students?|children|supplies|renovation|"
  r"summer|public|volunteer\w*|non.profit|"
  r"charity|donate|donation|sports|rehearsal|building|fundraising")
]
rules = [(label,rx(noun),rx(witness)) for label,noun,witness in groups]
counts=Counter()
examples={}
rng=random.Random(271226)
with source.open(encoding="utf-8") as file, output.open("w",encoding="utf-8") as out:
    for row in map(json.loads,file):
        title,pitch=norm(row["title"]),norm(row["pitch"])
        other=" ".join(row.get("alternate_offer_texts",()))+" "+norm(row.get("profile_blurb",""))
        combined=f"{title} {pitch} {other}"
        if scope.search(combined):
            continue
        direct=digital.search(pitch)
        mechanism=digital_use.search(pitch)
        if direct and mechanism and direct.span()!=mechanism.span() and not digital_mixed.search(combined):
            candidate=("digital-only videogame evidenced by platform and operation", direct, mechanism)
        elif not game_risk.search(combined):
            intent=deliver.search(pitch)
            if not intent:
                continue
            candidate=None
            for label,noun,witness in rules:
                medium=noun.search(pitch)
                corroboration=witness.search(pitch)
                if medium and corroboration and not (medium.start()<=corroboration.start()<medium.end()):
                    candidate=(label,medium,corroboration)
                    break
                from_title=noun.search(title)
                if from_title and corroboration:
                    candidate=(label,from_title,corroboration)
                    break
        else:
            continue
        if not candidate:
            continue
        label,offered,corroboration=candidate
        row.update(status="excluded_explicit_non_target_offer",rule=label,
                   evidence_phrase=offered.group(),corroborating_operation=corroboration.group())
        row.pop("alternate_offer_texts",None)
        counts[label]+=1
        print(json.dumps(row,ensure_ascii=False),file=out)
        keep=examples.setdefault(label,[])
        if len(keep)<13:
            keep.append(row)
        elif (p:=rng.randrange(counts[label]))<len(keep):
            keep[p]=row
qa.write_text(json.dumps({"rules":counts,"samples":examples},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
