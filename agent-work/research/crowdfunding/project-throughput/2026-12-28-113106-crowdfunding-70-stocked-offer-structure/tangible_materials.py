"""Recognize narrow product and exact manufacturing, physical use or performance scope."""
from pathlib import Path
import json
import sys
import direct_offer_clauses as scan
from scope_products import clean, words
from bounded_outputs import RPG

MIXED = words(r"wargame|playset|worldbuilding|campaign setting|for players|"
              r"rpg inspired|game props|map pack|gaming|warhammer|"
              r"roleplaying|gameplay|maps?|campaign guide|boardgame|"
              r"cards? for|terrain system|dice|miniature|print.and.play|"
              r"second campaign|relaunch\w*|our former project")
TYPES = (
 ("ordinary_clothing_made",
  r"(?:t[ -]?shirts?|hoodies?|polo shirts?|sweatshirts?|"
  r"cotton shirts?|denim jeans|winter hats?|fleece jackets?|sports underwear|"
  r"vegan shoes?|beanies?|trucker hats?|embroidered hats?|caps?|tank tops?)",
  r"fabric\w*|cotton|jersey knit|hand.sew\w*|stitch\w*|embroid\w*|"
  r"silk.screen\w*|screen.print\w*|screenprint\w*|organic|modal|washable|"
  r"sew\w*|elastic\w*|soft.washed|linens?|wool|printed on|recycled|printed by|100%|"
  r"sizes? (?:from|include|available)|denim|hand.print\w*|printed shirts?|"
  r"illustrate\w*|merino",
  r"fashion|crafts|art|design"),
 ("press_photographic_or_framed",
  r"(?:black.and.white (?:photos?|photography|prints?)|"
  r"photo essays?|photo albums?|prints? of (?:photos?|photographs?)|"
  r"photographic prints?|photographic exhibition|photo exhibitions?|"
  r"portfolio of (?:drawings?|photos?|photographs?)|street photography|photo books?)",
  r"(?:large.format|panorama\w*|monochrome|sepia|silver gelatin|"
  r"35mm|dye.sublim\w*|screen.print\w*|portrait\w*|exhibit\w*|"
  r"printed|shoot\w*|camera|darkroom|medium.format|gallery|photograph\w*|"
  r"archival paper|\d+ pages|photo (?:album|book)|series of \d+)",
  r"art|crafts|photography|publishing|design|journalism"),
 ("well_defined_pet_equipment",
  r"(?:cat beds?|dog beds?|dog collars?|cat collars?|pet harness\w*|"
  r"dog harness\w*|cat trees?|scratching posts?|pet carriers?|"
  r"dog toys?|cat toys?|pet feeders?|dog dishes?|pet bowls?)",
  r"recycl\w*|nonslip|machine.wash\w*|cotton|fleece|"
  r"water\w*|feed\w*|wood\w*|scrat\w*|"
  r"ventilat\w*|remov\w*|sisal|paw\w*|harnes\w*|"
  r"designed for (?:dogs?|cats?|pets?)|adjustab\w*|automatic|"
  r"chew\w*|secure\w*|vet\w*|safety|leash\w*|calm\w*",
  r"crafts|art|design|technology|fashion"),
 ("concrete_care_and_simple_accessory",
  r"(?:soap bars?|shampoo bars?|shampoo bottles?|bath bombs?|"
  r"lip balms?|moisturiz\w* creams?|skin cream|beard oils?|"
  r"soy candles?|soy wax candles?|scented candles?|bee\w* wax candles?|"
  r"electric toothbrush\w*|body scrubs?|bath salts?)",
  r"burn\w*|wax|soy|oil[s]?|hand.pou\w*|"
  r"scent\w*|lavender|shea butter|beeswax|natural ingredien\w*|"
  r"hand.made|handmade|vegan|sulfate.free|paraben.free|essential oil\w*|"
  r"aromatherapy|skin|moisturi\w*|recycl\w*|fragrance|clean\w*",
  r"crafts|design|fashion|technology|art"),
 ("domestic_fabric_and_measure",
  r"(?:bed sheets?|duvets?|blankets?|picnic blanket|"
  r"kitchen towels?|beach towels?|towels?|weighted blankets?|"
  r"curtains?|tablecloths?|aprons?|shower curtains?|throw pillows?|"
  r"bath towels?|table runners?|cloth napkins?)",
  r"wash\w*|cotton|polyester|lightweight|foam|"
  r"fiber\w*|fibr\w*|fabric\w*|non.slip|waterproof|"
  r"upholster\w*|insulat\w*|fleece|linen|flannel|"
  r"quil\w*|wool\w*|embroider\w*|absorb\w*|cozy|"
  r"\d+(?:\.\d+)?\s?(?:cm|mm|lbs|grams)|machine.wash\w*",
  r"crafts|design|fashion|technology|art|photography"),
 ("home_fixture_and_instrument",
  r"(?:water filter|air filter|air purifier|air quality sensor|"
  r"air quality monitor|doorbell|smoke detector|alarm clock|"
  r"desk lamps?|ceiling lights?|pendant lights?|desk lights?|"
  r"usb hub|solar lamp|weather station|smart thermostat|"
  r"outdoor lamps?|infrared thermometer|laser measuring tape)",
  r"sensor\w*|filtrat\w*|detect\w*|filte\w*|particle\w*|"
  r"purifi\w*|clean\w*|alert\w*|stainless|recharg\w*|"
  r"humidity|temperature|co2|solar|power\w*|"
  r"battery|\d+ ?(?:volts?|mah|hours?|feet|mm|cm|hz)|led|"
  r"water|usb|wireless|wifi|bluetooth|mat\w* finish|dimm\w*",
  r"technology|design|crafts|photography|art"),
 ("bicycle_repair_or_use",
  r"(?:bikeshare|bike lights?|cycling lights?|"
  r"bicycle lights?|bike lockers?|bike helmets?|bicycle tires?|"
  r"bike chains?|cycling gloves?|bicycle baskets?|bicycle locks?|"
  r"bike pedals?|bicycle trailers?|trail cameras?|electric scooters?|"
  r"bike repair (?:station|kit)|scooter wheels?|cycle stand)",
  r"chain[s]?|brak\w*|tire[s]?|frame[s]?|"
  r"waterproof|bike[s]?|bicycl\w*|tes\w*|"
  r"recharge\w*|stainles\w*|alumin\w*|"
  r"carbon|\d+ ?(?:mph|watts?|kg|mm|cm|hours?)|"
  r"safety|ride[s]?|cycling|batter\w*|wheels?|locks?|rider[s]?|"
  r"repair\w*|flash\w*|turn signal",
  r"technology|design|fashion|crafts|sports|photography|art"),
 ("named_durable_object",
  r"(?:coffee mugs?|ceramic bowls?|ceramic mugs?|stoneware mugs?|"
  r"ceramic planters?|porcelain figurines?|"
  r"decorative vases?|ceramic vases?|glassware|"
  r"coaster sets?|handmade pottery|ceramic studio|"
  r"ceramic tableware|handcrafted ceramics|jewelry dishes?|"
  r"stoneware bowls?|ceramic sculptures?)",
  r"stonewar\w*|porcelain|ceramic|dinnerware|"
  r"handcraft\w*|wheel.throw\w*|hand.made|"
  r"potter\w*|air dry|resin|design\w*|glaz\w*|"
  r"kiln\w*|dishwasher|fired|clay|nonstick|heat resistant|"
  r"\d+ pages|cast\w*|flower pot|mould\w*|"
  r"water\w*|paint\w*|handmake",
  r"crafts|art|design|food|fashion"),
 ("dated_public_program_only",
  r"(?:opera production|operatic performance|symphony concert|"
  r"orchestra concert|choir concert|"
  r"band tour|ballet production|contemporary ballet|dance film|"
  r"musical theatre production|string quartet concert|"
  r"piano recital|choir tour|arts showcase|"
  r"independent theatre|outdoor dance|public dance performance)",
  r"choreograph\w*|opera|perform\w*|rehears\w*|"
  r"premier\w*|stage|stagehand\w*|conductor|"
  r"tickets?|dancers?|singers?|piece of music|live music|"
  r"festival|audience|drama\w*|set (?:design|build)|"
  r"record\w*|venue|program\w*|compos\w*|affordable show",
  r"film|music|theater|dance|art"),
 ("ownership_book_or_performance",
  r"(?:comic strips?|fiction podcast|podcast interviews?|"
  r"photographic monograph|graphic memoir|"
  r"school yearbooks?|art zine|literary zine|"
  r"poetry chapbooks?|poetry manuscripts?|memoir|"
  r"factual biography|print newspaper|school newspaper|music magazine)",
  r"subscrib\w*|issue|publish\w*|narrat\w*|authors?|"
  r"by \w+ \w+|main character|tell\w* (?:the|my|a) story|"
  r"essays?|paragraph\w*|readers?|edited|pages?|"
  r"annotat\w*|story|stories|archiv\w*|"
  r"screenprint\w*|hand.drawn|fiction|voices?",
  r"publishing|comics|art|journalism|photography|film"),
)
ROWS=[(kind,words(output),words(proof),words(cat)) for kind,output,proof,cat in TYPES]
CLAUSE=words(r"fund\w*|help\w*|creat\w*|our|new|my|this|we need|"
             r"introduc\w*|a[n]?|custom\w*|build\w*|produce\w*|"
             r"hand\w*|availab\w*|deliver\w*|mak\w*|"
             r"design\w*|seek\w*|becom\w*|release\w*|celebrat\w*")


def identify(row):
    title,pitch,category=(clean(row.get(k)) for k in ("title","pitch","category"))
    text=" ".join((title,pitch,clean(row.get("profile_blurb")),
                  json.dumps(row.get("alternate_offer_texts") or [],ensure_ascii=False)))
    if RPG.search(text) or MIXED.search(text):
        return False
    if len(pitch.split())<6:
        return None
    results=[]
    for rule,noun,proof,tag in ROWS:
        if not tag.search(category):
            continue
        noun_title,noun_pitch = noun.search(title),noun.search(pitch)
        if not noun_title and (not noun_pitch or noun_pitch.start()>65):
            continue
        if not noun_title and noun_pitch.start()>10 and not CLAUSE.search(pitch[:noun_pitch.start()]):
            continue
        obj=(noun_title or noun_pitch).group()
        evidence=next((m.group() for m in proof.finditer(pitch)
                       if m.group() not in obj and
                       (not noun_pitch or m.end()<=noun_pitch.start() or m.start()>=noun_pitch.end())),None)
        if evidence:
            results.append((rule,"stated project deliverable with a separate primary detail",obj,evidence))
    return results[0] if len(results)==1 else None


if __name__=="__main__":
    scan.identify=identify
    scan.main(*map(Path,sys.argv[1:]))
