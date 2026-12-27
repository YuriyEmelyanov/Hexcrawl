"""Use independent creator statements about type and intended use of a funded offer."""
from collections import Counter
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

out, audit, exclusions, *sources = map(Path, sys.argv[1:])
known = {json.loads(line)["native_id"] for line in exclusions.open(encoding="utf-8")}
risk = re.compile(
    r"(?i)\b(?:hex\w*|point.?crawl|maps?|mapmaker|cartograph\w*|regional geography|"
    r"terrain|nearby hexes|sandbox|dungeons?|west marches|dnd|d&d|5e|d20|rpg\w*|ttrpg\w*|"
    r"table.?top|jdr|jeu\w* de rôle|rollenspiel|juegos? de rol|adventure module|"
    r"campaign setting|role.?play\w*|osr|game masters?|rule.?books?|dice|minis|"
    r"miniatures?|player characters?|setting book|expansion pack|stretch goals?|"
    r"world.?build\w*|interactive|immersive|relaunch\w*|reprint\w*|reissue|"
    r"previous campaign|new edition|second edition|gameplay|gamebook|"
    r"playing rules|playtest\w*|multiverse|rpg campaign)\b"
)
format_rules = [
    (
        "funded television, film, or radio work",
        r"film|movie|documentary|series|animation|episode|cartoon|screenplay|podcast|tv pilot|radio show",
        r"\bfilm festival\b|\bplanned shooting\b|\bfilmography\b|\bradio episode\b|\bvideo podcast\b|\bvoice cast\b|\bfilm school\b|\btheatrical\b|\bour actors?\b|\bthe director\b|\bpost.production\b|\bscreenings?\b|\b(?:producer|director)\s+of\b|\bfilm a\b|\b(?:our|my) (?:first |debut |graduation )?(?:short|movie|film|documentary|series)\b|\btelevision and radio\b|\bscript for\b|\bscript that\b|\bopening scene\b|\bshoot in\b|\bfilmed in\b|\bshooting on\b|\bbehind the scenes\b|\bpilot episode\b|\btelevision pilot\b|\baudio interviews\b|\binterviewing\b|\bepisodes (?:of|about|that)\b",
    ),
    (
        "bound publication for reading",
        r"novel|novella|book|memoir|poetry|journal|manual|comic|audiobook|graphic novel|guidebook|magazine",
        r"\b(?:publish|printing|bind|book launch|book tour)\w*\b|\b(?:hardback|hardcover|paperback)\b|\b(?:my|our) (?:second |first |debut )?novel\b|\bnovel (?:explores|features|follows|is about|that tells)\b|\bbook is (?:a|an|about)\b|\bthis (?:children.s |picture )?(?:book|novel|comic)\b|\bbook (?:lovers|stores|shops|series)\b|\bnovel set (?:on|in|during)\b|\b(?:book|comic|novel) (?:tells|told|details|charts|traces|embodies|examines|describes)\b|\bof short stories\b|\bebook\b|\bKindle edition\b|\bpublished author\b|\bread(?:ers|ership)\b|\bwritten by\b",
    ),
    (
        "performance production or music recording",
        r"music|record|ep|album|concert|tour|choir|orchestra|dance|musical|ballet|show|exhibition",
        r"\bmusic festival\b|\bconcert tour\b|\bconcert hall\b|\bband members?\b|\bmusicians?\b|\bstudio recording\b|\brecording studio\b|\b(?:five|ten|new|original) (?:songs|tracks)\b|\bsongwriting\b|\baudio mixing\b|\bsound engineering\b|\bstudio time\b|\balbum on vinyl\b|\bvinyl release\b|\bfull length\b|\bsheet music\b|\bguitarist\b|\bchoreograph\w*\b|\b(?:live|public|stage|theat\w*|dance) performance\b|\bplaywright\b|\blive in concert\b|\b(?:performers?|dancers?)\b|\bperforming at\b|\bthe exhibition at\b|\bselected for the exhibition\b|\bgallery exhibition\b",
    ),
    (
        "fabricated or hand-crafted consumer product",
        r"knife|sharpener|sunglasses|glasses|bottle|mug|cup|shirt|socks|mat|wallet|necklace|earrings|shoes|boot|dress|jewelry|bag|backpack|jacket|pen|cover|speaker|stand|charger|bicycle|helmet|clothing|light|bedding|pillow|lamps?|sensor|cases?|cards?|soap|candles?|bracelets?|toy|toys|plush|cutt?er|razors?|vases?|patches?|pins?|knives",
        r"\bstainless steel\b|\bripstop\b|\bmilled aluminium\b|\bcalfskin\b|\bfull grain\b|\btitanium\b|\breusable\b|\bnon.toxic\b|\blifetime warranty\b|\borganic cotton\b|\bcoated leather\b|\bwaterproof\b|\bhand.sewn\b|\bmachine washable\b|\bwashed in\b|\btemperature control\b|\bregulates temperature\b|\bfire resistant\b|\banti.slip\b|\bslip resistant\b|\bautomatic shut.off\b|\bwear resistant\b|\bsafety tested\b|\bavailable colors\b|\bplastic.free\b|\bbio.degradable\b|\bhand.made\b|\bhand.poured\b|\bUSB\b|\bBluetooth\b|\bembroider\w*\b|\bceramic\b|\brechargeable\b|\bsoft rubber\b|\bsilicone\b|\bmagnetic attachment\b|\bwindproof\b|\bcamping\b|\bhiking\b|\bfootwear\b|\bfabric\b",
    ),
    (
        "commercial food or farm production",
        r"food|brewery|coffee|café|cafe|farm|garden|market|bakery|sauce|bread|snack|beer|wine|tea|chocolate|store|restaurant|drink|cookies",
        r"\b(?:local|seasonal|fresh|natural|sustainable|organic|fair.trade) ingredients\b|\bseating for\b|\bfood preparation\b|\bcoffee beans\b|\bwholesale kitchen\b|\bcommercial kitchen\b|\bserve fresh\b|\bchef's\b|\burgent food\b|\bbaking\b|\bflavours?\b|\bspic(?:e|y|es)\b|\brecipes?\b|\bbarista\b|\bfarmers? market\b|\bgranola\b|\bvegan\b|\bvegetarian\b|\bveggies\b|\blocally grown\b|\bgluten.free\b|\blocal farmers\b|\bpet treats\b|\bseasonal produce\b|\bsmall.batch\b|\bfresh food\b|\borganic produce\b|\bbrew\w*\b|\bcheese\b|\blunch and dinner\b",
    ),
    (
        "software for an explicit consumer or business operation",
        r"app|application|software|website|site|platform|service|marketplace|portal",
        r"\b(?:search|apply) for jobs\b|\bworkout\b|\btraining plans?\b|\bmedical histor\w*\b|\binvoices?\b|\bcustomer records\b|\bpersonal financ\w*\b|\bwarehouse\b|\breal estate\b|\bfamily photos\b|\bsmall businesses\b|\bcustomer care\b|\bappointment\w*\b|\bfind a parking\b|\bpay online\b|\baccess your files\b|\bbook (?:a|an|your) (?:flight|appointment|room|hotel)\b|\bvet services\b|\bhelp students learn\b|\bexpense tracking\b|\bproject management\b|\bmobile banking\b|\bcalories\b|\bsongwriting\b|\bmaintenance tracking\b|\bcar rental\b|\bbusiness cards\b|\bbuild your own website\b|\bwebsite builder\b|\bcharity donation\b|\bshare recipes\b|\bdate night\b|\bmeet someone\b|\borganise photos\b|\borganize photos\b|\bcompare prices\b|\bcoupon\w*\b|\bcredit score\b",
    ),
]
rules = [(name, re.compile(r"\b(?:"+fmt+r")s?\b", re.I), re.compile(use,re.I)) for name, fmt, use in format_rules]
seed = random.Random(27012026)
counts = Counter()
samples = {}
with out.open("w",encoding="utf-8") as file:
    for source in sources:
        with source.open(encoding="utf-8") as incoming:
            for row in map(json.loads,incoming):
                i=row["native_id"]
                if i in known:
                    continue
                title=unicodedata.normalize("NFC",row["title"])
                pitch=unicodedata.normalize("NFC",row["pitch"])
                if len(pitch.split())<6 or risk.search(f"{title} {pitch} {row.get('profile_blurb','')}"):
                    continue
                for reason, format_expr, use_expr in rules:
                    format_match = format_expr.search(title)
                    intended_use = use_expr.search(pitch)
                    if not format_match or not intended_use:
                        continue
                    known.add(i)
                    counts[reason] += 1
                    row.update(status="excluded_explicit_non_target_offer",rule=reason,
                               offer_format=format_match.group(),pitch_evidence=intended_use.group())
                    print(json.dumps(row,ensure_ascii=False),file=file)
                    sample=samples.setdefault(reason,[])
                    if len(sample)<10:
                        sample.append(row)
                    elif (position:=seed.randrange(counts[reason]))<len(sample):
                        sample[position]=row
                    break
audit.write_text(json.dumps({"rules":counts,"samples":samples},ensure_ascii=False,indent=2)+"\n", encoding="utf-8")
