"""Find creator-described training, ordinary software, and practical objects not covered by earlier rules."""
from collections import Counter
import json
from pathlib import Path
import re
from importlib import import_module

here=Path(__file__).parent
base=import_module("2257_kickstarter_specific_pitch")
specifications=[
 ("explicit_training_offer",
  r"\b(?:language learning app|coding bootcamp|online coding course|programming course|"
  r"learn to (?:speak|write|bake|brew|sew|code|paint)|online (?:course|lessons|school of)|"
  r"tutorial videos?|handwriting app|painting workshops?|baking class|music lessons?|guitar lessons?)\b",
  r"\b(?:syllabus|learn|pronunci\w*|conversation\w*|native speakers?|students?|"
  r"lessons?|classroom|courses?|python|javascript|spanish|japanese|chinese|korean|"
  r"french|german|arabic|vocabulary|gramm\w*|fluen\w*|tutorial\w*|"
  r"practic\w*|how to |scale\w*|brush\w*|teach\w*|dough|yeast|crochet\w*|guitar\w*|"
  r"handwriting|editing|paint\w*|coding|baking|stitch\w*|\d+ (?:part|video|hour))\b"),
 ("concrete_civic_or_offline_consumer_service",
  r"\b(?:farmers market|farmers' market|community (?:radio|studio|library|garden)|"
  r"lost (?:pet|dog) (?:network|app)|pet (?:sitting|grooming) app|dog walking app|"
  r"(?:bike|bicycle|electric scooter) sharing app|carpool (?:app|service)|"
  r"restaurant booking app|parking (?:finder|app)|taxi (?:booking|app)|"
  r"airport shuttle (?:app|service)|flight booking (?:app|service)|"
  r"local (?:food|event) delivery (?:app|service)|civic engagement app|"
  r"flu (?:tracker|app)|waste (?:collection|recycling) app|"
  r"apartment finder|home rental app|"
  r"missing person app|tailoring service|self.service laundry)\b",
  r"\b(?:civic|book\w*|reserv\w*|recycl\w*|deliver\w*|online|"
  r"mobil\w*|apartment\w*|neighborhood|customers?|launch\w*|"
  r"rent\w*|community|discount\w*|list\w*|schools?|drivers?|passengers?|"
  r"elections?|volunteer\w*|restaurants?|connecting|find\w*|"
  r"repair\w*|industry|flight|ticket\w*|learn\w*|feeding|donate|"
  r"bicycl\w*|transport\w*|tickets?|fresh produce|care\w*|street\w*|"
  r"business\w*|parks?|opening|route\w*|dog\w*|groom\w*|pet\w*|cat\w*)\b"),
 ("independent_specific_work_utility",
  r"\b(?:(?:time tracking|invoice|invoicing|accounting|resume|appointment scheduling|"
  r"fitness coach|calorie counter|meal planning|language exchange|public transit|"
  r"audio recording|podcast editing|home security|calendar scheduling) (?:app|tool|software|service)|"
  r"app for (?:sleep tracking|handwriting|recipe sharing|patient monitoring|learning languages|"
  r"community reporting|income tracking|music practice|finding babysitters))\b",
  r"\b(?:invoice\w*|clients?|clients?|income|payroll|office|account\w*|"
  r"balance sheets?|spreadsheet\w*|reports?|billable|bookkeeping|"
  r"small business\w*|writers?|appointments?|process|workout\w*|editor|"
  r"train\w*|voice|budget\w*|subscribers?|health\w*|sessions?|"
  r"caregiv\w*|habit\w*|record\w*|podcasters?|subtitl\w*|interviews?|audio|"
  r"tracks?|compress\w*|recipes?|weight|nutrition|meal\w*|ingredient\w*|"
  r"realtim\w*|real.time|schedule\w*|manag\w*|rent\w*|payments?|events?)\b"),
 ("explicit_home_and_musical_instruments",
  r"\b(?:portable (?:guitar|record player|turntable)|headphone amp|synth module|"
  r"guitar pickup|guitar tuner|adjustable guitar strap|bass guitar pedal|"
  r"electric guitar|digital audio workstation|"
  r"earbuds for|wireless earbuds|portable (?:monitor|projector)|"
  r"refrigerator (?:organizer|drawer)|aquarium (?:filter|light)|"
  r"electric toothbrush|travel clothes steamer|water purifier|"
  r"rechargeable vacuum|hands.free trash can|heated lunchbox|"
  r"solar lantern|folding solar panel|wireless temperature sensor|"
  r"circuit board (?:for|with) (?:arduino|raspberry pi))\b",
  r"\b(?:batter\w*|watts?|\d+v|\d+ ?volts|capacitor\w*|microcontroller\w*|"
  r"bluetooth|wireless|frequency|heart rate|noise cancel\w*|usb\b|usb.c|"
  r"music\w*|radi\w*|instruments?|tuning|"
  r"echo|tone\w*|instrument\w*|adjustable|"
  r"wood\w*|brass|nylon|cotton|motor\w*|power\w*|"
  r"cartridge\w*|filters?|recycl\w*|weigh\w*|"
  r"recharg\w*|led\b|colors?|lumens?|purif\w*|particles?|"
  r"solar cells?|kitchen|steel|dishwasher|smoke|brushing|tuning|guitarists?)\b"),
]
rules=[(n,re.compile(a,re.I),re.compile(b,re.I)) for n,a,b in specifications]
guard=re.compile(r"\b(?:games?|gaming|recreation|playable|playtest\w*|interactive fiction|"
 r"avatar\w*|sandbox|create worlds|gaming controller|campaigns? for gamers?|"
 r"character generator|fictional campaign|bonus (?:kit|tool|book))\b",re.I)

def review(title,pitch):
    if not pitch or len(pitch)<42 or base.scope_guard.search(title+" "+pitch) or guard.search(title+" "+pitch):
        return None
    for name,purpose,detail in rules:
        product=purpose.search(title)
        if product and (m:=next((x for x in detail.finditer(pitch) if x.group().casefold() not in product.group().casefold()),None)):
            return name,product.group(),m.group()
    return None

prior_keys=base.excluded_keys
def excluded_keys():
    known=prior_keys()
    for f in ("r4-specific-pitch-candidates.json","r5-kickstarter-purpose-candidates.json",
              "r5-kickstarter-localized-candidates.json","r5-mendeley-technology-open.json"):
        known.update(r["native_id"] for r in json.loads((here/f).read_text()))
    return known

class OutPath:
    def __init__(self,path):
        self.path=path
        self.parent=path.parent
    def __truediv__(self,path):
        if path=="r4-specific-pitch-candidates.json":
            return self.path/"r5-kickstarter-specific-functions.json"
        return self.path/path

base.excluded_keys=excluded_keys
base.review=review
base.location=OutPath(here)
base.main()
