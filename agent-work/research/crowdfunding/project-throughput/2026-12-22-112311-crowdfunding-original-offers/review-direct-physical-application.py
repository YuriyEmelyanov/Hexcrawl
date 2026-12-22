"""Recognize original funded hardware through concrete application and technical evidence."""
import re
from review_genre_specific_deliverables import clean
from review_direct_software_execution import HOLD, rx
from review_concrete_categories import CORE
from review_csv import MIXED_BUNDLE

GUARD=rx(r"\b(?:prop|role[ -]?play\w*|rpg|game(?:s|play)?|gaming|cartograph\w*|"
         r"mapping|map(?:s|s? of)?|gameboard|board game|terrain|companion application|"
         r"as an example|proof of concept for game|tracking players)\b")

RULES=(
 ("sport_or_transport",("design/","technology/","fashion/","crafts/","food/"),
  rx(r"\b(?:bicycles?|scooters?|saddles?|bike lights?|bike racks?|bike frame|"
     r"paddleboards?|skateboards?|longboards?|wheels?|bicycle carriers?|"
     r"motorbike|motorcycle|luggage rack|snowshoes?|go[ -]?karts?)\b"),
  rx(r"\b(?:Riders?|commut(?:e|ers?|ing)|steer\w*|ride|cyclists?|cycling|"
     r"pedal\w*|carbon fiber|speed|stopping distance|ball bearings|"
     r"hub motors?|front[ -]wheel|shock absorption|rear suspension|"
     r"stopping power|saddle bag|brake\w*|be seen at night|bike commute|"
     r"mph|rechargeable battery|electric power|battery[ -]powered)\b")),
 ("workshop_and_technical_equipment",("design/","technology/","crafts/"),
  rx(r"\b(?:wire strippers?|screwdrivers?|drill bits?|laser engraving (?:machines?|system)|"
     r"laser cutters?|soldering (?:irons?|stations?)|engravers?|"
     r"fume extractors?|voltage meter|oscilloscopes?|"
     r"pliers|wrenches?|measuring tape|airbrush\w*|hydraulic pumps?|"
     r"guitar[ -]pedals?|control boards?|lighting equipment)\b"),
  rx(r"\b(?:replaceable heads?|blade\w*|screw\w*|grip|strips? (?:cables?|wires?)|"
     r"engrav\w*|shop work|electronics repair|circuit boards?|"
     r"watt(?:age|s)?|laser (?:diodes?|beams?|cutting)|microns?|torque|"
     r"resistance|recording studios?|soldering|paint\w*|speakers?|"
     r"acrylic sheets?|woodworking|home repair)\b")),
 ("domestic_or_pet_equipment",("design/","technology/","crafts/","food/","fashion/"),
  rx(r"\b(?:dog collars?|cat litter(?: box)?|pet food dispensers?|"
     r"pet feeders?|baby monitors?|baby strollers?|"
     r"plant pots?|seed[ -]starters?|greenhouses?|compost bins?|"
     r"coffee grinders?|coffee makers?|tea infusers?|water filters?|"
     r"blenders?|coffee brewers?|milk frothers?|"
     r"bike cargo|kitchen scales?|bread knives?|personal water bottles?|"
     r"laptop stands?|bathroom scales?|floor lamps?|shower heads?|"
     r"clothes dryers?|washing machines?|knee pads?|sleeping bags?)\b"),
  rx(r"\b(?:dogs?|cats?|beans?|coffee|temperature|roast\w*|"
     r"water usage|water pressure|milk|vegetables?|self[ -]watering|"
     r"seedlings?|humidity|potting soil|food waste|plants?|bottle|"
     r"height adjustments?|baby[ ’']s|nursery|drying|"
     r"cushion\w*|litt(?:er|le) box|luminous|RGB LEDs|night light|"
     r"brightness|dimmable|fragrance|kneel\w*|home appliances|"
     r"zippers?|down insulat\w*)\b"))
)


def rule(title,pitch,category):
    title,pitch=clean(title),clean(pitch)
    material=title+" "+pitch
    if len(pitch)<33 or any(pattern.search(material) for pattern in (HOLD,MIXED_BUNDLE,CORE,GUARD)):
        return None,None
    for name,prefix,product,feature in RULES:
        if category and category.startswith(prefix):
            equipment=product.search(material)
            spec=feature.search(pitch)
            if equipment and spec and spec.group().lower() not in equipment.group().lower():
                return f"E:creator_funds_{name}",f"{equipment.group()} | {spec.group()}"
    return None,None
