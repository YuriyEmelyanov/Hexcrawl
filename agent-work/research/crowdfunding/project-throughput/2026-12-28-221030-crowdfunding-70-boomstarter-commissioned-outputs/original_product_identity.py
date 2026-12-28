"""Reconcile manufactured consumer products based on material, practical operation and original delivery."""
import re
from positive_scope_formats import norm, words

COPIED_RPG = words(r"rpg[s]?|role.play\w*|dungeons?|table.?top|gaming|dice|"
                   r"miniatures?|wargam\w*|board game[s]?|card game[s]?|"
                   r"paint miniatur\w*|terrain|game designer|gamemaster|"
                   r"map pack|world build\w*|role play\w*|interactive adventure|"
                   r"another campaign|relaunch\w*|we funded before")
MAKES = words(r"we design\w*|we.ve built|designed to|made to|"
              r"we (?:created|invented|built|are developing|are building|"
              r"are manufacturing|have developed|are developing|need to build)|"
              r"we work\w*|our first prototype|manufactur\w*|production run|"
              r"after several prototypes|first batch|tools and molds|"
              r"prototyp\w*|engineer\w*|the first batch|in production|"
              r"years developing|in the process of|essential for this work")
MATERIAL = words(r"steel|food.grade|alumin\w*|titanium|copper|"
                 r"brass|reinforced|carbon fiber|shatterproof|waterproof|"
                 r"insulated|wooden|silicone|polycarbon\w*|"
                 r"lithium|battery|foam|usb|sensor[s]?|"
                 r"plastic|recycle\w*|rubber|bamboo|thread|"
                 r"mesh|cotton|polyester|water resistant|nylon|"
                 r"glass|steel|black anodized")
FUNCTIONS = [
    (r"(?:water filter|kettle|pour.over|coffee filter|filter cartridge|"
     r"water tank|drain plugs?|coffee maker|coffee brewer|tea maker|"
     r"thermos|bottle|faucet|garden hose|cooler|beverage can)",
     r"filter\w* (?:water|coffee)|"
     r"(?:holds?|contains?|pour\w*) .{1,20}(?:water|liquid|coffee|tea|"
     r"drink\w*|milk|heat|ounces?)|brewing|stays cold|hot water|"
     r"water pressure|filters? out"),
    (r"(?:adapter|ethernet|hubs?|charger|charging|"
     r"connector|power bank|batteries|battery|power supply|solar panel|solar cell|"
     r"lighting sensor|led lamp|electric drive|switch|dash camera)",
     r"charg\w* (?:up to|the|your|its)|"
     r"plug\w* into|wireless network|power output|"
     r"\d+(?:\.\d+)?\s?(?:watts?|volts?|mah|amps?)|"
     r"voltage|power consumption|solar energy|oscillat\w*|"
     r"electrical currents?|power (?:port|connector|cord)|ethernet"),
    (r"(?:camera mounts?|camera adapter|tripod|"
     r"camera rig|monopod|DSLR|photographic camera|camera|"
     r"lens|telephoto|optical device|video recorder|microphone|"
     r"sound card|audio interface)",
     r"focus\w*|telephoto|lenses|camera body|"
     r"shutter|hdmi|viewfinder|shot stability|"
     r"frame rate|\d+fps|\d+k video|\d+mm|handheld recording|microphone"),
    (r"(?:jacket|hoodie|windbreaker|weatherproof coat|raincoat|"
     r"clothing|socks|shirts?|gloves?|shoes|work boot|"
     r"hiking gear|sunglasses|chest pack|travel bag|pouch|"
     r"backpack|fleece|sport goggles|headphones|earbuds?)",
     r"windproof|pockets?|weatherproof|flexible fabric|composite|"
     r"carry\w* (?:your|a|the|up to)|"
     r"compress\w*|stays warm|weather (?:conditions|resistance)|"
     r"rain|lining|stretch\w*|thread[s]?|impact resist\w*"),
    (r"(?:surgical trainer|sewing tool|carpentry|razor handle|razor|skincare|soap|"
     r"paint brush|spade|shovel|coffee dispenser|"
     r"knife sharpener|screwdriver|drill|soldering|measuring cup|"
     r"wrench|strainer|ceiling fan|portable heater|"
     r"drying rack|folding chair|chair|workbench|adjustable desk|"
     r"door stopper|coat hook|vacuum|ceramic cookware)",
     r"tighten\w*|cutting|blade|temperature settings|"
     r"countertop|clean\w*|compress\w*|vacuum|insulat\w*|"
     r"handle|precise|fitting|lift\w*|wall mount|mounting|pegboard|"
     r"rivet\w*|thread[s]?|screw\w*|block heat"),
]
OPERATIONS = [(words(x),words(y)) for x,y in FUNCTIONS]
DELIVERY=words(r"early bird|shipping|delivery|your own|comes with|includes|"
               r"unboxed|choose a size|selected color|select a color|"
               r"retail price|pre.order|one unit|one set|"
               r"you will receive|you get|delivered|wholesale")
ADJACENT = words(r"we will add|next edition|option to add|collection of accessories|"
                 r"add.on|another country|winner gets|part of an rpg")
PRODUCT_AREA=words(r"hardware|gadgets|design|wearables|technology|crafts|"
                   r"jewelry|fashion|photography|product design|audio")
STOP=set("this that will with your early bird special project world first most which people release designed design launch introducing support global saturday sunday latest more better digital physical now get case case2 one home studio camera series original model limited".split())
TOKENS=re.compile(r"\b[a-zA-Z0-9][a-zA-Z0-9_-]{3,}\b")

def select(row):
    if not PRODUCT_AREA.search(row.get("source_category") or ""):
        return None
    title,pitch,story=map(norm,(row["title"],row["blurb"],row["story"]))
    if len(story)<280 or not row["rewards"]:
        return None
    all_rewards=" ".join(row["rewards"])
    if COPIED_RPG.search(" ".join((title,pitch,story,all_rewards))):
        return None
    names={m.group().casefold().rstrip("s") for m in TOKENS.finditer(title) if m.group().casefold() not in STOP}
    if not names:
        return None
    offer=title+" "+pitch+" "+story[:1800]
    detail_story=story[:12000]
    proposed=MAKES.search(detail_story)
    if not proposed:
        return None
    grouped=[]
    for object_regex, action in OPERATIONS:
        object_match=object_regex.search(title+" "+pitch)
        usage=action.search(pitch+" "+detail_story)
        material=MATERIAL.search(detail_story)
        if not (object_match and usage and material):
            continue
        shop=next((lot for lot in row["rewards"] if DELIVERY.search(lot) and
                   any(m.group().casefold().rstrip("s")==object_match.group().casefold().rstrip("s")
                       for m in object_regex.finditer(lot)) and
                   (names.intersection(m.group().casefold().rstrip("s") for m in TOKENS.finditer(lot))
                    or DELIVERY.search(lot).group().casefold() in {"you get","you will receive","includes"}) and
                   not ADJACENT.search(lot)),None)
        if shop:
            grouped.append((object_match.group(),usage.group(),material.group(),shop))
    if len(grouped)!=1:
        return None
    obj,usage,material,lot=grouped[0]
    return {"rule":"original_exact_consumer_product_promise","verdict":"excluded",
            "scope_evidence":{"product":obj,"operation":usage,"material_or_component":material,
                              "short_reward_locator":lot[:170]}}
