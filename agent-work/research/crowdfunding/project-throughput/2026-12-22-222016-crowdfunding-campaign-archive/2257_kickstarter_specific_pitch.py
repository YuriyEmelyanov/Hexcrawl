"""Find uncounted, explicitly identified physical and cultural offers in cached Kickstarter descriptions."""
import collections
import gzip
import json
from pathlib import Path
import re
import sqlite3

location = Path(__file__).parent
scope_guard = re.compile(
    r"\b(?:hex\w*|maps?|role[ -]?play\w*|rpg\w*|osr|dnd|d\s*&\s*d|"
    r"cartograph\w*|world[ -]?build\w*|gamemaster|game master|dungeon\w*|"
    r"table[ -]?top|board[ -]?game|card[ -]?game|adventure module|"
    r"fantasy setting|stretch goal|gamebook|playable adventure)\b", re.I
)

specifications = [
    ("identified_sculpture_or_jewel",
     r"\b(?:earrings?|necklaces?|bracelets?|pendants?|wedding rings?|enamel pins?|ceramic sculptures?)\b",
     r"\b(?:sterling silver|silver plated|14k gold|18k gold|hand[ -]cast|hand[ -]made|"
     r"hard enamel|soft enamel|pin backing|lost wax|gold plating|gemstones?|bronze|porcelain|glazed clay)\b"),
    ("identified_apparel_or_carrying_goods",
     r"\b(?:messenger bags?|briefcases?|wallets?|tote bags?|purses?|beanies?|t[ -]shirts?|hoodies?|"
     r"swimwear|swimsuits?|leggings?|jeans|denim jackets?|streetwear|sneakers?|slippers?)\b",
     r"\b(?:vegetable[ -]tanned|selvedge|full[ -]grain|leather|canvas|nylon|organic cotton|"
     r"knit(?:ted)?|embroider\w*|screen[ -]print\w*|cotton blends?|hand[ -]sewn|"
     r"laptop sleeves?|zipper\w*|adjustable straps?|hand[ -]stitch\w*|waterproof fabric)\b"),
    ("identified_ceramic_or_household_fixture",
     r"\b(?:mugs?|coffee cups?|tableware|candleholders?|planters?|plant pots?|soap dishes?|"
     r"wall clocks?|standing desks?|cutlery|kitchen knives|towels?|bedding|beer glasses)\b",
     r"\b(?:ceramic|stoneware|porcelain|hand[ -]thrown|hand[ -]made|bamboo|100% cotton|"
     r"stainless steel|solid wood|stainless|machine wash\w*|food[ -]grade|oven[ -]safe|"
     r"microwave[ -]safe|dishwasher[ -]safe|kiln[ -]fir\w*)\b"),
    ("identified_food_or_personal_care",
     r"\b(?:hot sauce|salsa|protein bars?|kombucha|chocolate bars?|ice cream|"
     r"coffee beans|cold brew|skin creams?|shampoo|conditioner|lip balm|beard oil|"
     r"deodorants?|sunscreens?|skincare|hand[ -]made soaps?)\b",
     r"\b(?:ingredients?|vegan|small batch|organic|natural oils?|dairy[ -]free|"
     r"gluten[ -]free|roasted|beans|jars?|bottl\w*|shelf[ -]stable|"
     r"vitamins?|shea butter|essential oils?|cruelty[ -]free|plant[ -]based|"
     r"added sugar|sulfate[ -]free|SPF ?\d+)\b"),
    ("identified_performance_production",
     r"\b(?:dance performance|stage play|stage production|theatrical production|"
     r"stand[ -]up comedy|comedy special|dance recital|ballet production|puppet show)\b",
     r"\b(?:audiences?|perfor\w* on stage|actors?|choreograph\w*|dress rehearsals?|"
     r"theatre|theater|cast members|touring|venue|opening night|tickets?|premiere)\b"),
    ("identified_dedicated_non_game_electronics",
     r"\b(?:microphones?|audio interfaces?|headphone amplifiers?|guitar pedals?|"
     r"guitar amplifiers?|synthesizers?|digital pianos?|doorbell cameras?|"
     r"streaming cameras?|charging cables?|charging stations?|wireless chargers?)\b",
     r"\b(?:USB(?:[ -]C)?|Bluetooth|low[ -]latency|stereo|outputs?|audio inputs?|"
     r"LED|volts?|watts?|dual coil|oscillators?|sample rate|milliamp\w*|"
     r"control knobs?|controllers?|balanced audio)\b"),
]
RULES = [(code, re.compile(offer, re.I), re.compile(detail, re.I))
         for code, offer, detail in specifications]

def review(title, pitch):
    if not pitch or len(pitch) < 52 or scope_guard.search(title + " " + pitch):
        return None
    for code, offer, detail in RULES:
        product = offer.search(title)
        if not product:
            continue
        property_detail = detail.search(pitch)
        if property_detail and property_detail.group().casefold() not in product.group().casefold():
            return code, product.group(), property_detail.group()
    return None

def excluded_keys():
    w = location
    keys = set()
    for path in (w.parent / "dedup-source").glob("t*.gz"):
        with gzip.open(path, "rt") as source:
            for line in source:
                fields = line.rstrip("\n").split("\t")
                if len(fields) > 1 and fields[0].isdigit() and not re.fullmatch(r"U\d(?:[:].*)?", fields[1]):
                    keys.add(int(fields[0]))
    for name in (
        "r3-prior-run-decision-keys.json", "r4-current-decided.json", "2016-xridge-closed.json",
        "1917-ks-current-native-ids.json", "2016-existing-native-keys.json",
        "2016-affirmative-prior.json", "r4-initial-adjudication-keys.json",
        "r4-independent-closed-keys.json",
    ):
        keys.update(int(k) for k in json.loads((w / name).read_text()))
    keys.update(json.loads((w.parent / "run072443-known-closed-ks.json").read_text()))
    keys.update(json.loads((w / "current-reviewed-ids.json").read_text())["Kickstarter"])
    keys.update(int(r["native_id"]) for r in json.loads((w / "dec2026-known-current.json").read_text()))
    keys.update(int(r["native_id"]) for r in json.loads((w / "dec2026-v6-raw.json").read_text())["rows"])
    for name in ("r3-warc-queue.json", "r4-next-warc-queue.json"):
        keys.update(row[3] for row in json.loads((w / name).read_text()))
    return keys

def normalize_route(route):
    return (route or "").split("?", 1)[0].rstrip("/").lower().split("kickstarter.com")[-1]

def main():
    known = excluded_keys()
    route_groups = collections.defaultdict(set)
    by_native_id = collections.defaultdict(list)
    for filename in ("1621-creator-cache.sqlite", "171944-bitmorse-source.sqlite"):
        database = sqlite3.connect(location / filename)
        for row in database.execute("SELECT * FROM archives"):
            key, title, dt, cat, outcome, route, pitch, source, line, member, identity, group = row
            if route:
                route_groups[normalize_route(route)].add(key)
            by_native_id[key].append(row)
    result = []
    for key, versions in by_native_id.items():
        if key in known:
            continue
        identity = {(row[2], normalize_route(row[5])) for row in versions}
        if len(identity) != 1:
            continue
        dt, route = next(iter(identity))
        if not route.startswith("/projects/") or len(route.split("/")) != 4 or (
            not dt or not "2010-01-01" <= dt < "2026-12-04"
        ) or len(route_groups[route]) != 1:
            continue
        for row in sorted(versions, key=lambda row: len(row[6] or ""), reverse=True):
            _, title, _, cat, outcome, canonical, pitch, source, line, member, provenance, group = row
            verdict = review(title, pitch)
            if verdict:
                code, offer, detail = verdict
                result.append({"platform":"Kickstarter", "native_id":key, "title":title,
                               "launch_utc":dt,"launch_year":int(dt[:4]),"canonical_url":canonical,
                               "source_url": source,"source_locator":{"physical_csv_line":line,
                               "archive_member":member,"identity_source":provenance,"archive_group":group},
                               "outcome":outcome,"status":"excluded","rule_id":code,"pitch":pitch,
                               "evidence_terms":[offer,detail],
                               "basis":f"The archived creator headline offers {offer!r} and its pitch specifies {detail!r}, corroborating the stated unrelated product or performance."})
                break
    result.sort(key=lambda r: (r["launch_year"]>2018,r["rule_id"],r["launch_year"],r["native_id"]))
    (location / "r4-specific-pitch-candidates.json").write_text(json.dumps(result,ensure_ascii=False))
    print(len(result), collections.Counter(r["rule_id"] for r in result), collections.Counter(r["launch_year"] for r in result))

if __name__ == "__main__":
    main()
