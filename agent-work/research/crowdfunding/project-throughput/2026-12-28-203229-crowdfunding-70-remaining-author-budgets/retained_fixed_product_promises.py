"""Recognize additional bounded products offered in the pitch, story, and original reward."""
import authored_production_and_promise as original
from positive_scope_formats import words


NEW_PRODUCTS = (
    ("small_business_terminal", r"cash registers?|card readers?|point.of.sale terminals?",
     r"process(?:ing)? payments?|accept (?:debit|credit) cards?|cash drawer|chip.and.pin|receipt printer"),
    ("pocket_hand_tool", r"multitools?|multi.tools?|pocket screwdrivers?|precision screwdrivers?|utility knives?",
     r"bit holder|replaceable blade|bottle opener|torx|flathead|phillips|wire stripper"),
    ("outdoor_heat_tool", r"camping stoves?|camp stoves?|wood.burning stoves?|portable grills?|barbecue grills?",
     r"fuel canister|propane|wood pellets|charcoal|boil water|grill grate|gas burner|heat output"),
    ("outdoor_shelter", r"camping tents?|backpacking tents?|hammocks?|sleeping bags?|portable shelters?",
     r"tent poles?|rainfly|groundsheet|waterproof fabric|hammock straps?|sleeping pad|insulated lining"),
    ("outdoor_hydration", r"hydration packs?|hydration bladders?|insulated bottles?|sports bottles?|bottle holders?",
     r"drinking tube|water bladder|refill\w*|fluid ounces|leak.proof cap|holds water|bpa.free"),
    ("consumer_loudspeaker", r"bluetooth speakers?|portable speakers?|wireless speakers?|loudspeakers?",
     r"speaker drivers?|audio output|sound pressure|bass response|amplifier|audio input|battery life|playback"),
    ("consumer_audio_earphone", r"earbuds?|in.ear headphones?|wireless headphones?|noise.cancel(?:l)?ing headphones?",
     r"noise.cancel(?:l)?ation|ear tips?|sound isolation|battery life|volume control|frequency response|ear cups?"),
    ("audio_adapter_device", r"headphone amplifiers?|headphone amps?|audio interfaces?|digital.to.analog converters?",
     r"audio output|input impedance|sampling rate|headphone jack|line input|audio signals?|gain control"),
    ("storage_and_carry_for_gear", r"tool bags?|camera backpacks?|laptop backpacks?|saddle bags?|saddlebags?|luggage organizers?",
     r"zippered compartments?|carrying capacity|camera gear|padded compartments?|shoulder straps?|luggage space"),
    ("vehicle_cargo_mount", r"roof racks?|bike racks?|tow hitch racks?|motorcycle mounts?|motorcycle racks?|kayak racks?",
     r"vehicle roof|tow hitch|hitch receiver|mounting bracket|load limit|roof rails|roof bars"),
    ("garage_storage_system", r"tool racks?|tool organizers?|bike storage racks?|pegboards?|storage shelves?",
     r"wall mounts?|garage wall|load capacity|peg holes|anchor points?|detach\w*|hooks and brackets"),
    ("clothing_designed_for_work", r"work gloves?|gardening gloves?|cycling gloves?|work pants?|work jackets?|work shoes?|work boots?",
     r"abrasion|reinforced seams?|ventilat\w*|steel toes?|composite toes?|grip material|cut resistance|kneepad|fabric"),
    ("sport_practice_equipment", r"golf trainers?|golf putters?|golf clubs?|tennis rackets?|badminton rackets?|practice nets?",
     r"putting stroke|club head|swing speed|racquet strings?|string tension|tennis ball|golf ball|practice swing"),
    ("kitchen_fixed_utensil", r"bread knives?|chef.s knives?|kitchen scissors|cutting boards?|rolling pins?|silicone spatulas?",
     r"cutting edge|cutting surface|food.grade|knife blade|countertop|blade sharpness|food preparation|dough"),
    ("hot_beverage_serving", r"travel mugs?|coffee mugs?|ceramic mugs?|thermos flasks?|temperature.control mugs?",
     r"liquid ounces|double.wall|heat retention|hot beverage|insulat\w*|seal\w* lid|spill.resistant"),
    ("household_water_fitting", r"showerheads?|shower heads?|water bottles?|faucet adapters?|water filter pitchers?",
     r"water pressure|flow rate|replaceable filter|filter cartridge|water filtration|spray pattern|fluid ounces"),
    ("household_power_control", r"smart plugs?|power strips?|wall outlets?|extension cords?|wireless chargers?",
     r"current draw|charging coils?|power outlet|smartphone charging|power socket|\d+ watts|qi charging"),
    ("printed_garment", r"screen.printed shirts?|graphic t.shirts?|printed tees?|printed t.shirts?|cotton shirts?",
     r"cotton|screen print\w*|garment sizes?|apparel|choose your size|hand.print\w*|fabric types?"),
    ("jewelry_wearable", r"pendant necklaces?|sterling silver rings?|silver necklaces?|charm bracelets?|wedding rings?",
     r"ring sizes?|sterling silver|jewelry chain|pendant size|cast in silver|hand.polished|precious metals"),
    ("compact_electronic_input", r"mechanical keyboards?|gaming mice|computer mice|ergonomic keyboards?|macro pads?",
     r"key switches?|keystrokes?|keycaps?|mouse sensor|scroll wheel|usb connection|press\w* keys|switch sockets"),
    ("physical_coffee_container", r"coffee canisters?|tea infusers?|tea strainers?|coffee scoops?",
     r"coffee grounds|loose.leaf tea|ground coffee|air.tight seal|brewing|stainless steel mesh|measuring spoon"),
    ("woodworking_guides", r"miter gauges?|router jigs?|drill guides?|saw guides?|woodworking clamps?",
     r"workpiece|clamp\w*|saw blade|carpentry|cutting angles?|routing|drill bits?|wood stock"),
    ("personal_care_application", r"shaving brushes?|razor blades?|shaving soap|beard oils?|sunscreen lotions?",
     r"facial hair|shaving cream|razor handle|skin care|apply to skin|\bspf\b|skin protection|brush bristles"),
    ("reusable_napkin_cloth", r"cloth diapers?|cloth nappies|reusable nappies|lunch wraps?|reusable food wraps?",
     r"machine.wash\w*|absorbent|waterproof lining|reusable fabric|food storage|food.grade|keep food fresh"),
)


original.FAMILIES = [(label, words(product), words(usage)) for label, product, usage in NEW_PRODUCTS]
decide = original.decide
