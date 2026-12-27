"""Bulk screen on an explicitly described deliverable with safeguards for mixed offers."""
from collections import Counter
import json
from pathlib import Path
import random
import re
import sys

source, blocked_path, output, qa_path = map(Path, sys.argv[1:5])
blocked = {
    json.loads(line)["native_id"]
    for line in blocked_path.read_text(encoding="utf-8").splitlines()
}
definitions = {
    "purpose-built physical product": (
        r"bamboo toothbrush|reusable straws?|luggage tags?|ornamental plants|garden planters?|bath towels?|dish towels?|hand towels?|shower curtains?|massage ball|bicycle light|bike light|bicycle lock|bike lock|bicycle helmet|bike helmet|bicycle trailer|cargo bike|folding bike|wall mount|mounting bracket|car mount|reusable water bottle|insulated water bottle|reusable coffee cup|reusable coffee filter|pour.over coffee|pour.over brewer|rechargeable batteries|portable fan|ceiling fan|portable heater|desk fan|energy saving lamp|dimmable lights|LED light strips?|push button switch|ballpoint pen|mechanical pencil|fountain pen|pen nibs?|paint sets?|engraving machine|laser engraver|CNC machine|CNC router|laser cutter|woodworking tools?|woodworking jig|woodworking bench|clamp rack|welding table|soldering station|soldering iron|precision screwdriver|hex key|tire inflator|bottle opener|can opener|knife sharpener|chef.s knife|bread knife|chef knife|oven mitts?|cutlery set|reusable cutlery|cast iron skillet|bread making|pressure cooker|cooking thermometer|travel cup|thermal mug|reusable straw|collapsible cup|reusable napkins?|microwave oven|measuring spoons?|water storage tank|magnetic knife|salad spinner|vegetable peeler|vegetable slicer|electric kettle|silicone baking|rolling pin|reusable gloves|baby carrier|baby stroller|diaper bag|cloth diapers?|child car seat|pet harness|dog collars?|dog treats?|cat scratchw*|bird feeders?|hummingbird feeders?|chicken coop|chicken feeder|bee hives?|bee hive|beehives?|greenhouses?|watering can|seed trays?|plant stand|succulent pots?|self.watering|raised garden beds?|hydroponic kit|plant growth|rain barrel|rainwater collection|solar charger|power adapter|wall charger|charging dock|laptop sleeve|laptop stand|monitor stand|desk mount|computer mouse|computer case|computer monitor|portable keyboard|mechanical keyboard|external hard drive|wireless earbuds|wireless headphones|in.ear monitors|bluetooth headset|hearing aids?|bass strings|guitar straps?|guitar amplifier|guitar amp|tube amplifier|audio interface|vinyl storage|record cleaner|speaker stands?|digital oscilloscope|spectrum analyzer|circuit board|USB hub|cable sleeve|heart rate monitor|rowing machine|exercise equipment|home gym|gym bag|knee brace|leg brace|orthopedic shoes|weightlifting belt|resistance bands|jump ropes?|balance board|foam roller|arm sling|wetsuits?|horse saddles?|saddle pads?|archery bow|archery targets?|fishing rods?|fishing line|fishing lures?|fishing tackle|ski goggles|diving mask|climbing shoes|climbing rope|carabiner clips?|safety goggles|safety boots|motorcycle boots|motorcycle jackets?|motorcycle helmet|bullet journal|planner stickers|scrapbook album",
        r"design|prototype|develop|build|manufactur|produc|engineer|tooling|introduc|invent|creat|releas|mak|batch|fabricat|pre.?order|launch",
    ),
    "fixed creator publication": (
        r"personal memoir|self.help book|travel guidebook|mountaineering guide|portrait series|family history book|family memoir|photography project|street photography|architecture photography|landscape photography|travel photography|underwater photography|wildlife photography|fine art photography|photography book|book of photos|documentary photographs|fashion photography|letterpress book|reference cookbook|bread recipes|fish recipes|restaurant recipes|vegan cookbook|vegetarian cookbook|recipe book|dessert recipes|plant.based cookbook|cake recipes|guide to breastfeeding|breastfeeding guide|pregnancy guide|parenting guide|classroom supplies|annual literary magazine|literary journal|poetry chapbook|book of poems|book of poetry|poems and illustrations|poetry anthology|poetry collection|short poetry|collection of poems|sudoku puzzles|crossword puzzles|memoir about|story of my life|my life story|stories of survivors|historical archive|family archive|a collection of interviews|independent newspaper|school yearbook|school newspaper|independent magazine on|black and white photographs|black and white portraits|photo book of",
        r"publish|print|releas|produc|creat|mak|compile|record|photograph|writ|design|translat|fund|help",
    ),
    "food, hospitality or agriculture": (
        r"home bakery|produce grown|certified organic|pasture.raised|dairy products|dairy farm|dairy cows|microgreens|urban farm|community farm|food pantry|food bank|food processing|grain mill|small.batch coffee|micro.roastery|roastery|organic coffee|coffee subscription|fresh roasted coffee|ice cream shop|ice cream truck|vegan ice cream|food truck|restaurant space|street food|catering business|supper club|brunch spot|cocktail bar|wine bar|winery|craft beer|brewery|taproom|microbrewery|kitchen equipment|butchery|food packaging|fermentation|fermented food|raw milk|goat cheese|soy sauce|hot sauce|pepper sauce|salsa recipes|healthy snacks|protein snacks|healthy treats|protein powder|meal kit|bottled juice|fresh juices|cold pressed juice|chili flakes|seasoning blends?|spice blends?|artisan cheese|flavored popcorn|handmade chocolates|artisan chocolate|sugar.free treats|food cooperative|food co.op|community orchard|school garden|school cafeteria|indoor farm|domestic farm|sustainable farming|farm equipment|organic vegetables|organic produce|coffee shop|tea shop|refill shop",
        r"grow|harvest|creat|build|buy|expand|start|launch|fund|help|open|produc|bottl|bring|install|establish|purchas",
    ),
    "live, audio or screen production": (
        r"studio album|full.length album|album recording|first single|our debut EP|their debut EP|sheet music edition|studio recording|recording studio|music tracks|recording equipment|recording sessions|choir concert|choral concert|chamber orchestra|chamber music|symphony orchestra|opera performance|opera production|ballet company|ballet production|ballet performance|concert series|music festival|music venue|touring band|tour expenses|concert tour|dance troupe|choreography project|theatre production|theater production|stage production|live performance at|gospel choir|radio program|radio broadcast|audio production|podcast interviews|community radio|radio station|documentary about|documentary on|documentary following|rehearsal room|film premiere|premiere screening|film negative|postproduction expenses|post.production for|post production for|complete principal photography|film in post.production|filmed interviews|new documentary|in production on|original documentary|comedy pilot|web series following|short comedy film|video shoot|music video for|lyric video",
        r"fund|financ|releas|mak|creat|bring|complet|film|record|shoot|edit|finish|mix|master|perform|stage|rehears|compil|press|launch|produc|premier|tour|renovate",
    ),
    "explicit local service or infrastructure": (
        r"solar panels for|install solar|public playground|children.s playground|community swimming pool|public swimming pool|local animal shelter|wildlife rescue|animal sanctuary|veterinary bills|veterinary care|clean drinking water|classroom renovation|school building|community center|community centre|school library|public library renovation|property restoration|restore a historic building|renovate a historic building|purchase a historic building|historic building renovation|restore a church|building renovation|rent a studio|renovating the studio|open a studio|commercial workshop|university scholarships|piano lessons|dance lessons|music lessons|swimming lessons|primary school students|primary school pupils|young musicians|wheelchair accessible|rehabilitation centre|rehabilitation center|emergency food assistance|homeless shelter|disaster relief|storm damage|flood relief|hurricane relief|disability support|nursing home|dental treatment|surgery costs|medical treatment|medical equipment|ambulance service|street lighting|neighborhood garden|neighbourhood garden|community composting|composting facility|recycling facility installation",
        r"fund|rais|support|help|build|repair|rent|open|renovat|restor|provid|collect|purchas|install|replac|cover|creat|pay|expand",
    ),
    "multilingual explicit production": (
        r"court.métrage|long.métrage|production audiovisuelle|film documentaire|court.metrage|película documental|cortometraje|largometraje|vídeo musical|videoclip musical|álbum musical|grabar un disco|grabar nuestro disco|un clip musical|nouvel album|premier album|enregistrement de mon album|enregistrement de notre album|album de musique|livre de poésie|recueil de poésie|recueil de poèmes|livre de recettes|roman autobiographique|livre de photographies|exposition photo|festival de musique|spectacle de danse|compagnie de danse|restaurant végétalien|camion restaurant|café associatif|potager collectif|jardin partagé|huerto urbano|restaurante vegano|comida vegana|livro de receitas|livro de poesia|cortometraggio|film documentario|libro di cucina|libro di poesie|ein dokumentarfilm|kurzfilm|dokumentarfilm über|ein musikerlebnis|unser debütalbum|ein neues album|mein erstes album|ein kochbuch|kinderkleidung",
        r"aider|financ|réalis|cré|publ|enregistr|mont|ouvr|sort|constru|produc|grab|rodar|realiz|crea|ayud|apoy|edita|imprim|publicar|finanzi|realizz|erstel|entwickel|dreh|produzier|finanzier|veröffentlich",
    ),
}
risk = re.compile(
    r"(?i)\b(?:hex(?:es|esque|agonal|crawl|grid)?|maps?|mapping|mapmaker|cartograph\w*|"
    r"terrain|dungeons?|games?|gaming|gamif\w*|dice|die roll|table.?top|jdr|jdr\s|jeux?|joueurs?|"
    r"rpg\w*|ttrpg\w*|role.?play\w*|wargam\w*|gm screen|d20|5e|dnd|d&d|2e|osr|ose|"
    r"pathfinder|osric|dolmenwood|mausritter|hexcrawl|shadowdark|cthulhu|m[öo]rk borg|"
    r"interactive|immersive|world.?build\w*|choose your own|adventure module|adventure book|"
    r"campaign setting|rulebooks?|miniatures?|character sheets?|monster manual|fantasy|"
    r"bestiary|token set|lore|starter kit|starter set|relaunch|reprint|reboot|second printing|"
    r"new edition|second edition|re.iss[u]?e|re.release|previous campaign|back on kickstarter|"
    r"boardgame|board game|card game|gamebook|expansion pack|stretch goals?|gamescom|testimonial|(?:part|chapter|volume|book|number|vol)\.?\s+(?:2|3|ii|iii))\b"
)
rules = {
    kind: (
        re.compile(r"\b(?:" + pair[0] + r")\b", re.I),
        re.compile(r"\b(?:" + pair[1] + r")\w*", re.I),
    )
    for kind, pair in definitions.items()
}
candidates = {}
summary = Counter()
groups = {}
with source.open(encoding="utf-8") as incoming:
    for line in incoming:
        item = json.loads(line)
        title, pitch = item["title"], item["pitch"]
        if item["native_id"] in blocked or len(pitch.split()) < 6:
            continue
        if risk.search(f"{title} {pitch} {item.get('profile_blurb', '')}"):
            continue
        for kind, (deliverable, action) in rules.items():
            direct = deliverable.search(pitch)
            corroborating = deliverable.search(title)
            intent = action.search(pitch)
            if not direct or not (intent or corroborating):
                continue
            item.update(
                status="excluded_explicit_non_target_offer",
                rule="concrete contextual offer outside the RPG/hexcrawl scope",
                evidence_family=kind,
                evidence_phrase=direct.group(),
                independent_signal=(intent or corroborating).group(),
            )
            groups.setdefault(kind, []).append(item)
            candidates[item["native_id"]] = item
            summary[kind] += 1
            break
with output.open("w", encoding="utf-8") as ledger:
    for item in candidates.values():
        print(json.dumps(item, ensure_ascii=False), file=ledger)
randomizer = random.Random(20261227)
sample = [
    {k: item[k] for k in ("native_id", "title", "pitch", "evidence_family", "evidence_phrase", "independent_signal")}
    for group in groups.values()
    for item in randomizer.sample(group, min(18, len(group)))
]
qa_path.write_text(json.dumps({"rules": summary, "sample": sample}, ensure_ascii=False, indent=2) + "\n")
