"""Recognize original rewards for narrowly specified household, craft and accessibility products."""
import authored_production_and_promise as original
from positive_scope_formats import words

PRODUCTS = (
    ("pet_water_or_feeding", r"(?:automatic |smart )?pet feeders?|dog water fountains?|cat water fountains?|pet water dispensers?|slow feed(?:er|ing) bowls?",
     r"feeding schedules?|portion control|kibble|food dispensing|pour water|filter cartridges?|pet hydration"),
    ("pet_training_and_cleaning", r"dog leashes?|pet leashes?|dog harness(?:es)?|pet carriers?|dog beds?|litter box(?:es)?|litter trays?",
     r"adjustable harness|washable cover|litter scoop|litter tray|washable liners?|dog walking|leash attachment|pet bed covers?|odor control"),
    ("plant_cultivation", r"plant pots?|fabric planters?|hanging planters?|self.watering planters?|hydroponic gardens?|indoor grow lights?|seed starter kits?",
     r"grow media|potting soil|water reservoir|plant roots?|herb garden|grow seedlings|photosynthesis|drainage|hydroponics"),
    ("manual_fiber_crafts", r"knitting needles?|crochet hooks?|embroidery kits?|weaving looms?|spinning wheels?|sewing patterns?|quilting rulers?",
     r"needle sizes?|cotton thread|stitch count|stitch markers?|bamboo needles?|warp threads?|weaving yarn|embroidery floss|quilting blocks?"),
    ("timekeeping_and_scheduling", r"activity planners?|appointment calendars?|fitness journals?|weekly planners?|day planners?|academic planners?",
     r"weekly spreads?|habit tracking|school terms?|appointments?|paper weight|writing pages?|planning pages?|monthly spreads?"),
    ("personal_sleeping_gear", r"sleep masks?|weighted blankets?|neck pillows?|travel pillows?|memory foam pillows?|sleep headbands?",
     r"memory foam|pillowcase|washable cover|keep the light out|blocks ambient light|neck support|beads? weight|inner blanket"),
    ("reusable_packaging", r"silicone food bags?|food storage containers?|reusable food bags?|reusable sandwich bags?|waterproof lunch bags?|thermal lunch bags?",
     r"food.safe silicone|air.tight|freezer.safe|food grade|dishwasher.safe|sealing system|heat insulated|food storage"),
    ("cleaning_or_waste_management", r"lint rollers?|vacuum cleaners?|robot vacuums?|compost bins?|compost tumblers?|toilet brushes?|scrub brushes?",
     r"vacuum suction|vacuum motor|cleaning brush|replacement filters?|scrub the|dustbin|organic waste|composting process"),
    ("health_carry_and_assistance", r"wheelchair cushions?|walking canes?|walking sticks?|pill organi[sz]ers?|insulin cases?|hearing protection earplugs?",
     r"to prevent pressure sores|walking support|pill compartments?|prescription dosage|insulin pens?|decibel reduction|impact noise"),
    ("occupation_logging", r"time clocks?|digital logbooks?|paper logbooks?|training logbooks?|expense trackers?|recipe notebooks?",
     r"time sheets?|work hours|bookkeeping|expense categor|ingredients and instructions|blank log pages?|daily schedules?"),
    ("repair_and_measuring", r"calipers?|digital calipers?|measuring tapes?|socket wrenches?|hex keys?|allen wrenches?|screwdriver sets?",
     r"measurements? in millimeters|tolerance|torque|magnetic bits?|measuring accuracy|inside diameter|outside diameter"),
    ("personal_attention", r"meditation timers?|guided meditation cds?|guided meditation downloads?|yoga mats?|yoga blocks?|foam rollers?",
     r"guided meditation sessions?|mindfulness|poses?|body weight|foam density|tension relief|slip resistant|pilates"),
    ("camping_cooking", r"dutch ovens?|thermometers? for cooking|sous vide cookers?|smoker thermometers?|food thermometers?|reusable skewers?",
     r"cooking temperature|water bath|meat temperature|gas grill|charcoal grill|food probe|cast iron|food.safe steel"),
    ("automotive_repair", r"tire gauges?|tire inflators?|jump starters?|dashboard cameras?|car dash cams?|on.board diagnostic scanners?",
     r"tire pressure|car tires?|vehicle battery|dashboard mount|trouble codes?|engine codes?|jump.starting|vehicle data"),
    ("water_and_outdoor_protection", r"life jackets?|waterproof dry bags?|waterproof pouches?|sailing gloves?|surfboard covers?|surfboard leashes?",
     r"buoyancy|seams are sealed|waterproof seam|water ingress|surfboard leash|stand.up paddling|saltwater resistance"),
    ("audio_music_accessories", r"guitar straps?|guitar stands?|guitar cases?|instrument stands?|harmonica holders?|record sleeves?|vinyl record storage boxes?",
     r"carry your guitar|solid body guitar|acoustic guitars?|musical instruments?|shoulder strap|guitar neck|vinyl records?|33 rpm"),
    ("physical_storage_for_shoes", r"shoe racks?|shoe trees?|shoe storage boxes?|boot dryers?|shoe organisers?|shoe organizers?",
     r"storing shoes|footwear|holds pairs of shoes|shoe sizes?|air circulation|drying boots"),
    ("actual_meal_or_snack", r"vegan snacks?|gluten.free breads?|peanut butter cups?|energy bars?|protein bars?|cookie dough|vegan cookies?|granola bars?",
     r"allergen|gluten.free|natural ingredients|per serving|protein content|grams of protein|baked in|high fiber|nutrition facts"),
)

original.FAMILIES = [(label, words(subject), words(use)) for label, subject, use in PRODUCTS]
decide = original.decide
