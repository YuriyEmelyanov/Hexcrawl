"""Find declared conventional operations in the original technology or service offer."""
import json
from pathlib import Path
import sys

import direct_offer_clauses as scan
from bounded_outputs import RPG
from scope_products import clean, words

OTHER = words(r"game[ -]?play|game characters?|world generation|"
              r"gaming|tabletop|world maps?|campaign manager|dice|"
              r"players?|game designers?|gamified|"
              r"satellite map|map editor|create\w* a map|"
              r"real.time strategy|interactive story|"
              r"relaunch\w*|our last campaign|old version")

OFFER = words(r"website|web site|(?:mobile|smartphone|android|iphone|ios|"
              r"desktop|web|social) (?:application|app|platform)|"
              r"our app|new app|a[n]? app|programmable controller|"
              r"wearables?|wearable device|fitness tracker|"
              r"cloud service|our software|camera|scanner|router|"
              r"a[n]? printer|3d scanner|electronic device|"
              r"wireless device|portable device|touch screen|recording device")

ACTIVE = words(r"build\w*|fund\w*|help (?:us|me)|"
               r"release\w*|rais\w*|install\w*|"
               r"create\w*|design\w*|provide\w*|"
               r"manufactur\w*|produc\w*|develop\w*|launch\w*|"
               r"first|my|our|new|a project")
WITNESSES = [
    ("actual_class_or_workspace", r"(?:teaches?|learn|lessons?|train\w*|tutor\w*|provid\w*) .{1,35}"
     r"(?:coding|languages?|python|mathematics|physics|algebra|"
     r"music theory|instruments?|schoolwork|interview skills|"
     r"singing|language exchange|fitness classes?|danc\w*|"
     r"certification|lesson plans?)",
     r"practice|course\w*|teacher\w*|students?|learners?|"
     r"beginners?|subscription|sessions?|"
     r"online|live lessons|assignments?|mobile|video"),
    ("concrete_fitness_and_audio_tracking", r"(?:record\w*|log\w*|track\w*|monitor\w*) .{1,35}"
     r"(?:heart rate|running speed|running pace|"
     r"cycling distances?|workouts?|steps?|sleep|"
     r"mood|invoices?|exercise|water intake|"
     r"daily habits?|food intake|meeting notes|"
     r"interviews?|audio clips?|body temperature|"
     r"weight records?|blood pressure)",
     r"automati\w*|bluetooth|wireless|notification\w*|"
     r"alerts?|android|iphone|tracking|wearable|sync\w*|"
     r"daily|activity|mobile|\d+ ?(?:kg|g|hours?|km|mm)"),
    ("document_exchange_at_work", r"(?:scan\w*|shar\w*|stor\w*|submi\w*|upload\w*|"
     r"downloa\w*|deliver\w*|forward\w*|index\w*|"
     r"digitiz\w*|manag\w*) .{1,35}(?:receipts?|"
     r"manuscripts?|invoices?|travel documents?|documents?|"
     r"project files|job applications?|listings?|"
     r"expenses?|customer lists?|\bpdfs?\b|usb drives?|"
     r"contracts?|business cards?|audio files?|"
     r"family photos?|product photos?)",
     r"cloud|phone|paper|search\w*|email|android|"
     r"desktop|synchron\w*|file system|folder\w*|"
     r"orders?|queue|printer|travel|editing|edit\w*"),
    ("actual_market_or_appointments", r"(?:connect\w*|match\w*|find\w*|reserv\w*|"
     r"book\w*|rent\w*|buy|sell|compar\w*|"
     r"schedule\w*) .{1,35}(?:"
     r"groceries|flights|restaurants?|employment|"
     r"customers?|coaches?|contractors?|"
     r"house cleaners?|local shops?|restaurant tables?|"
     r"repair specialists?|doctors?|medical specialists?|"
     r"lawyers?|nannies|babysitters?|local jobs|"
     r"taxis|rides?|parking spots?|pet sitters?|"
     r"long.term rentals?)",
     r"payment\w*|service[s]?|location\w*|"
     r"online|customers?|notifications?|online listings?|"
     r"app|search\w*|filter\w*|local|sign up|customer support"),
    ("printing_imaging_with_dimensions", r"(?:scan\w*|print\w*|capture\w*|"
     r"digitiz\w*|stabiliz\w*|transfer\w*) .{1,32}(?:"
     r"3d objects?|video|photos?|images?|audio|"
     r"paperwork|paper documents?|polaroid\w*|"
     r"liquid resin|artwork|film|drawings?|"
     r"vhs tapes?|film negatives?|slides?)",
     r"resolution|usb|ccd sensor|sensor\w*|"
     r"lifepo\w*|memory card|physical|hdmi|"
     r"pixels?|focus|\d+ ?(?:mm|hrs?|hours?|volts?|mah|mp)|"
     r"wireless|hd|oled|led|40k|4k"),
]
PATTERNS = [(group,words(run),words(proof)) for group,run,proof in WITNESSES]
CATEGORIES = words(r"design|art|crafts|technology|journalism|photography|film|video")


def identify(row):
    title,pitch,tag = (clean(row.get(key)) for key in ("title","pitch","category"))
    if not CATEGORIES.search(tag) or len(pitch.split())<7:
        return None
    alternates = json.dumps(row.get("alternate_offer_texts") or [],ensure_ascii=False)
    text = " ".join((title,pitch,clean(row.get("profile_blurb")),alternates))
    if RPG.search(text) or OTHER.search(text):
        return False
    medium = OFFER.search(title) or OFFER.search(pitch)
    if not medium or not ACTIVE.search(title+" "+pitch):
        return None
    candidates=[]
    for group,rule,detail in PATTERNS:
        action = rule.search(pitch)
        if not action:
            continue
        independent = next((p.group() for p in detail.finditer(pitch) if
                            (p.end()<=action.start() or p.start()>=action.end()) and
                            p.group() not in medium.group()),None)
        if independent:
            candidates.append((group,medium.group(),action.group(),independent))
    return candidates[0] if len(candidates)==1 else None


if __name__=="__main__":
    scan.identify=identify
    scan.main(*map(Path,sys.argv[1:]))
