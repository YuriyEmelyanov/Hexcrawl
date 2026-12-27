"""Credit campaign copy explicitly specifying physical or digital utility deliverables."""
from collections import Counter, defaultdict
from pathlib import Path
import json
import random
import sys

from declared_offers import MIXED, TABLETOP, normalized, rx

# Clearly identified objects and an independent physical or functional detail.
FORMS = {
    "jewelry_construction":(
        r"earrings?|necklaces?|titanium rings?|engagement rings?|jewellery|jewelry|cufflinks?",
        r"sterling silver|gold.plated|karat|hypoallergenic|earlobe[s]?|beaded|ge[mn]stone[s]?|"
        r"stainless steel|gold filled|precious metals?|pendant chain|clasp|studs?|handcrafted|"
        r"jewellery collection|jewelry collection|earring collection|silver chain"
    ),
    "functional_cookware":(
        r"cast.iron skillets?|frying pans?|pressure cookers?|sauce pans?|cast.iron pans?|"
        r"chef.s knives|chef.s knife|bread maker[s]?|waffle makers?|salad spinners?|"
        r"garlic presses?|coffee grinders?|espresso machines?|spice grinders?",
        r"non.stick|nonstick|cookware|seasoned iron|stovetops?|flame|flatware|"
        r"roast\w*|recipes?|froth\w*|brewing|blade|sharp\w*|dishwasher|"
        r"coffee bean[s]?|grounds|roast|cups?|grind\w*|cooking|kitchen|heat\w*"
    ),
    "skin_or_hair_care":(
        r"body butter|shampoo bars?|natural shampoo|facial serum|lip balm|"
        r"beard oils?|sunscreens?|face creams?|bath bombs?|moisturizers?|"
        r"lotions?|hair oils?|skin serum|natural deodorants?",
        r"skin|hair|moisturi[zst]\w*|allergy|sensitive|ingredient[s]?|"
        r"scent\w*|fragrance[s]?|essential oil[s]?|aromatherapy|"
        r"natural oils?|aloe|vitamin|botanical\w*|conditioner|"
        r"handmade|vegan|sulfate|formula\w*|shea butter"
    ),
    "portable_energy_and_devices":(
        r"power banks?|portable batteries|solar chargers?|usb chargers?|wireless charge\w*|"
        r"battery packs?|battery cases?|wireless earbuds?|earphones?|"
        r"noise.cancell\w* headphones?|bluetooth speakers?|portable speakers?",
        r"watts?|wattage|usb|mAh|battery|batteries|recharge\w*|bluetooth|"
        r"hours of playtime|charging|charge[s]?|portable|voltage|"
        r"sound quality|audio|sound system|connectivity|music"
    ),
    "physical_timepiece":(
        r"chronograph watches?|mechanical watches?|automatic watches?|"
        r"wristwatches?|diving watches?|quartz watches?|smartwatches?|watch straps?",
        r"hour[s]?|minute[s]?|timepiece[s]?|chronograph|mechaquartz|movement|"
        r"rotate\w*|ceramic bezel|stainless steel|sapphire glass|"
        r"leather|wrist|water resist\w*|power reserve|phosphorescent"
    ),
    "garment_and_tailoring":(
        r"jeans|denim jackets?|tailored shirts?|t.shirts?|hoodies?|"
        r"swimwear|underwear|swimsuits?|bikinis?|raincoats?|cycling jerseys?",
        r"\borganic cotton|\b100\s*%\s*cotton|fabric|cotton blend|"
        r"sizes? (?:xxl|xs|s to|up to)|colou?rways?|"
        r"clothing line|apparel brand|silkscreen|screen.print\w*|"
        r"garment[s]?|fashion line|wearable|"
        r"embroider\w*|sewn|hand sewn|stitch\w*|custom prints?"
    ),
    "pet_gear":(
        r"dog leashes?|dog collars?|cat collars?|dog harnesses?|"
        r"cat litter boxes?|pet kennels?|dog beds?|dog strollers?|"
        r"pet food bowls?|dog bowl[s]?|cat scratch\w*",
        r"your dog|your cat|puppies|pets?|claws|scratch\w*|"
        r"pet owner[s]?|walk\w*|adjustable|buckle|"
        r"durab\w*|scoop\w*|fur|leash|paw[s]?|lick\w*"
    ),
    "precision_photography":(
        r"camera lenses?|lens caps?|camera bags?|camera straps?|"
        r"camera grips?|action cameras?|photography tripods?|"
        r"strobe lights?|camera gimbals?",
        r"photography|filming|film\w*|shot[s]?|optical|"
        r"mount\w*|lens|photographers?|exposure|shutter[s]?|"
        r"dslr|focal length|camera body|mirrorless|adjustable|"
        r"record\w*|image stabilization"
    ),
    "generic_workout_utility":(
        r"exercise bikes?|stationary bikes?|treadmills?|weight benches?|"
        r"resistance bands?|dumbbells?|kettlebells?|golf clubs?|golf training aid[s]?|"
        r"swim goggles?|baseball helmets?|baseball (?:mitts?|gloves?)",
        r"exercise|workout[s]?|train\w*|cycling|stationary|"
        r"strength|fitness|muscles|home gym|swing|athletes?|"
        r"golfer[s]?|pitcher[s]?|hitting|helmet[s]?|glove[s]?|\d+\s*(?:lbs?|pounds?|kg)"
    ),
    "business_processing_software":(
        r"accounting apps?|payroll (?:apps?|software)|invoicing (?:apps?|software)|"
        r"budgeting apps?|restaurant booking (?:apps?|software)|"
        r"appointment schedul\w* (?:app|software)|fitness tracking apps?|"
        r"inventory management (?:apps?|software)|"
        r"property management (?:apps?|software)|parental control apps?",
        r"invoice\w*|tax(?:es)?|customer[s]?|exercise|calories|gym|"
        r"workout[s]?|account[s]?|tracking|receipts?|"
        r"expense[s]?|payment[s]?|payroll|venue[s]?|book\w*|inventory|"
        r"stock|reserv\w*|revenue|business\w*|schedul\w*|appointment[s]?"
    ),
    "ordinary_gardening_equipment":(
        r"seed kits?|seed starting kits?|herb growing kits?|plant pots?|"
        r"plant (?:watering systems?|irrigation)|composters?|raised beds?|"
        r"indoor greenhouses?|bird feeders?|potted plants?|vegetable seeds?",
        r"germinat\w*|soil|garden\w*|watering|seeds?|planting|roots?|nutrients?|"
        r"potting|harvest\w*|vegetables?|balconies|sunlight|humidity|wild birds"
    ),
    "bag_and_luggage":(
        r"travel (?:backpacks?|suitcases?|luggage)|laptop backpacks?|"
        r"rucksacks?|duffel bags?|laptop sleeves?|hand luggage|carry.on bags?|"
        r"wallets?|cardholders?|passport holders?",
        r"pocket[s]?|zipper[s]?|compartments?|carry|laptop|"
        r"carry.on|waterproof|cup holders?|strap[s]?|lightweight|"
        r"leather|cash|credit cards?|cards and cash|RFID|capacity"
    ),
    "textile_home_utility":(
        r"linen sheets?|bed sheets?|duvet covers?|throw blankets?|bath towels?|"
        r"memory foam pillows?|orthopedic pillows?|weighted blankets?|blackout curtains?",
        r"bedroom|cotton|bedding|sleep\w*|mattress|warm|breathable|"
        r"weigh\w*|sofa|curtain\w*|privacy|window[s]?|"
        r"night\w*|fabric|fabrication|stitched|microfib\w*"
    ),
}
RULES={name:(rx(noun),rx(detail)) for name,(noun,detail) in FORMS.items()}
DIRECT=rx(r"our|this|my|create\w*|design\w*|made|produce\w*|"
          r"crafted?|new|launch\w*|patent\w*|build\w*|bring\w*|"
          r"develop\w*|world.s first|first ever|collection|premium")
EXTRA_RISK=rx(
    r"gaming|table ?games?|games?|jouer|jeu[x]?|spiel\w*|juego[s]?|joc[os]?|gioc\w*|"
    r"boardgame\w*|role.?play\w*|geek\w*|lore|fantasy (?:maps?|accessories)|"
    r"adventures? for|cosplay|roll (?:a|your)|quest rewards?|story pack|"
    r"props?|creative pack|cartes [àa] jouer|includes? a novel|accompanying novel|"
    r"manga|dioramas?|sci.fi collection|token[s]?|module[s]? for|fiction"
)


def classify(row):
    title,pitch=normalized(row["title"]),normalized(row["pitch"])
    if not title or not pitch:
        return None,None
    other = [normalized(row.get("profile_blurb")),*(normalized(t) for t in (row.get("alternate_offer_texts") or [])
                                                if isinstance(t,str))]
    full=" ".join([title,pitch,*other])
    risk=MIXED.search(full) or EXTRA_RISK.search(full) or TABLETOP.search(" ".join([row.get("category") or "",row.get("subcategory") or ""]))
    proof=[]
    for rule,(form,detail) in RULES.items():
        name_in_title=form.search(title)
        name_in_pitch=form.search(pitch)
        if not (name_in_title or name_in_pitch):
            continue
        if not name_in_title and not DIRECT.search(pitch):
            continue
        name=name_in_pitch or name_in_title
        locality=pitch if not name_in_pitch else pitch[:name_in_pitch.start()]+" "+pitch[name_in_pitch.end():]
        fact=detail.search(locality)
        if fact:
            proof.append((rule,name.group(),fact.group()))
    if len(proof)!=1:
        return None,risk
    rule,name,fact=proof[0]
    return dict(row,rule="specified_" + rule,offered_product=name,
                independent_physical_or_functional_witness=fact,
                status="excluded_explicit_non_target_offer"),risk


def main():
    directory,source=map(Path,sys.argv[1:])
    withheld={}
    decisions={}
    positives_with_risk={}
    for line,row in enumerate(map(json.loads,source.open()),1):
        evidence,scope_hold=classify(row)
        native=row["native_id"]
        if scope_hold:
            withheld.setdefault(native,{"signal":scope_hold.group(),"source_line":line})
        if evidence:
            target=positives_with_risk if scope_hold else decisions
            target.setdefault(native,dict(evidence,collapsed_input_row=line))
    safe = [decisions[key] for key in sorted(decisions) if key not in withheld]
    holds=[dict((decisions.get(key) or positives_with_risk[key]),
                status="hold_possible_mixed_or_target_scope",risk=withheld[key])
           for key in sorted((set(decisions)|set(positives_with_risk)) & set(withheld))]
    for filename, rows in (("named-product-raw.ndjson",safe),("kickstarter-named-product-holds.ndjson",holds)):
        with (directory/filename).open("w") as out:
            for row in rows:
                print(json.dumps(row,ensure_ascii=False),file=out)
    randomizer=random.Random(5999)
    grouped=defaultdict(list)
    for row in safe:
        grouped[row["rule"]].append(row)
    summary={"counts": dict(Counter(r["rule"] for r in safe)), "raw_accepted":len(safe),"held":len(holds)}
    qa={**summary,"samples":{rule:randomizer.sample(items,min(35,len(items))) for rule,items in grouped.items()}}
    (directory/"named-product-audit.json").write_text(json.dumps(qa,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps(summary,ensure_ascii=False,indent=2))


if __name__=="__main__":
    main()
