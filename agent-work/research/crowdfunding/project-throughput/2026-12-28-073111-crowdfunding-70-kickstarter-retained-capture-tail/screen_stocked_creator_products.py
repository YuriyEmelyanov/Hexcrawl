"""Reopen stocked short pitches when they name a concrete, non-tabletop deliverable."""
from collections import Counter, defaultdict
from pathlib import Path
import gzip
import hashlib
import json
import random
import re
import sys
import unicodedata

from reconcile import CROWDFUNDING, checkpoint_chain, read, replay

root, previous, source, out = map(Path, sys.argv[1:5])
legacy = json.loads(gzip.decompress((out / 'legacy-credited-native.json.gz').read_bytes()))
_, prior = replay(root, previous)
excluded = set(legacy) | {native for platform, native in prior if platform == "Kickstarter"}

def normalize(text):
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())

guard = re.compile(r"\b(?:ttrpg\w*|games?|gaming|gamif\w+|gamers?|role[ -]?play\w*|table[ -]?top|rpg\w*|osr|hex\w*|dungeons?|"
                   r"miniatures?|dioramas?|dice|card decks?|campaign setting|adventure module|maps?|cartograph\w*|"
                   r"terrain|virtual tabletop|vtt|interactive|playable|puzzles?|choose your own|print.and.play|"
                   r"monster manual|bestiary|rulebooks?|character sheets?|immersive|collectible cards?|"
                   r"meeples?|tokens?|kickstarter.{0,30}stretch goals)\b")
groups = {
    "listen_to_recorded_music": (
        r"music|recording|album|vinyl|\bep\b",
        r"\b(?:(?:our|my|the|his|her) (?:new |first |second |third |fourth |fifth |sixth |next |debut |solo |upcoming |full[ -]length ){1,3}(?:album|ep)\b|(?:studio|live|acoustic|debut) album|"
        r"(?:recording|mixing|mastering|pressing) (?:my|our|the|a) (?:new |debut |first |second )?(?:album|ep)|"
        r"(?:a|an) (?:[0-9]+|five|six|seven|eight|nine|ten|twelve)[ -](?:songs?|tracks?) (?:album|ep))\b",
        r"record\w*|mixing|musician\w*|studio|vinyl|songs?|band|singer|instrumental|music|tracks?|pressing"
    ),
    "watch_a_fixed_film": (
        r"film|movie|short|cinema|documentary|production",
        r"\b(?:short (?:film|documentary)|feature[ -]length (?:film|documentary)|(?:feature|documentary) film|independent feature film|music video)\b",
        r"filming|shooting|post[ -]production|casting|cinematograph\w*|actress|director|on[ -]location|"
        r"stars? (?:as|in)|screenplay|film festivals?|production costs?|filmmaker\w*|(?:directed|produced|written) by"
    ),
    "read_fiction_or_nonfiction_edition": (
        r"publishing|comics|literature|books?|novel|poetry",
        r"\b(?:graphic novel|historical novel|fantasy novel|fiction novel|cookbook|poetry collection|"
        r"collection of (?:short stories|poems)|picture book|children.s (?:picture )?book|comic book)\b",
        r"comic pages?|print\w*|hardbacks?|hardcovers?|softcovers?|paperbacks?|illustrat\w*|publis\w*|"
        r"story about|tells the (?:story|tale)|readers?|graphic artist|memoir|chapters?"
    ),
    "wear_or_carry_named_physical_item": (
        r"fashion|design|wearables|apparel|accessories",
        r"\b(?:wristwatch|mechanical watch|sunglasses|running shoes|leather wallet|tote bag|"
        r"leather (?:bag|backpack|briefcase)|(?:denim|leather|rain) jacket|(?:fountain|ballpoint) pen)\b",
        r"stitched|leather|\bstrap\b|polariz\w*|\buv\b|pockets?|stainless steel|titanium|waterproof|"
        r"water[ -]resistan\w*|watch movement|cotton|recycled|fabric|\bink\b|\bnib\b|"
        r"\bmesh\b|insulated|zipper|ergonomic|lined"
    ),
    "prepare_or_consume_named_food": (
        r"food|drink|restaurant|crafts",
        r"\b(?:coffee beans|coffee roaster|craft beer|chocolate bars?|hot sauce|sourdough bread|"
        r"ice cream shop|food truck|vegan bakery|tea blends?|maple syrup)\b",
        r"brewing|roast\w*|organic|locally|ingredients?|flavou?rs?|bottl\w*|beans?|fair trade|"
        r"handcrafted|gluten[ -]free|recipes?|pastries|serve|cacao|tast\w*|ferment\w*"
    ),
    "install_or_operate_named_hardware": (
        r"technology|design|hardware|gadgets",
        r"\b(?:wireless (?:headphones|earbuds|charger)|solar (?:panel|charger)|bicycle lights?|"
        r"electric (?:bicycle|bike)|3d printer|soldering station|electric skateboard|usb[ -]c hub|"
        r"mechanical keyboard|air purifier|camera lens)\b",
        r"mah\b|watts?\b|bluetooth|\bled\b|battery|\bvolts?\b|aluminum|aluminium|"
        r"wireless charging|noise cancellation|recharg\w*|\bkeycaps?\b|\bfilament\b|"
        r"\bmount\w*|\bfold\w*|carbon fiber|speed|compact|portable|\bsensor\b|"
        r"\bport\b|\bports\b|air quality|filter|\blightweight\b"
    ),
}
groups.update({
    "wear_or_collect_identified_pins_and_apparel": (
        r"art|fashion|design|craft",
        r"\b(?:enamel pins?|lapel pins?|embroidered patches?|printed (?:t-shirts?|hoodies)|pin collection|"
        r"t-shirts?|hoodies)\b",
        r"hard enamel|soft enamel|plated|pin backs?|original designs?|embroider\w*|embroider\w*|"
        r"cotton|polyester|\bprint\w*|\bapparel\b|\bwear\w*|\bsticker\w*|screen[ -]print\w*",
    ),
    "fixed_display_art_and_photobooks": (
        r"art|photography|craft|publishing",
        r"\b(?:art prints?|fine art prints?|photo(?:graphy)? book|photo(?:graphy)? zine|"
        r"gicl[eé]e prints?|wall art|sculptures?)\b",
        r"archival (?:ink|paper)|signed|numbered|mounted|framed|clay|ceramic|portraits?|"
        r"film photography|limited edition|limited run|gicl[eé]e|illustrat\w*|woodblock",
    ),
    "explicit_local_venue_or_tour": (
        r"food|theater|film|music|dance|craft|photography",
        r"\b(?:music festival|theatre festival|film festival|art exhibition|food festival|concert tour|"
        r"theatre production|ballet production|dance performance|coffee shop|bookshop)\b",
        r"tickets?|venue|rehears\w*|stage|visitors?|opening in|rental|local community|"
        r"touring|audience|seating|live music|espresso|barista",
    ),
    "install_a_specified_single_purpose_household_product": (
        r"technology|design|craft|gadgets",
        r"\b(?:kitchen knives?|chef.s knife|knife sharpener|portable (?:water )?filters?|carbon filter|"
        r"doorbell|home alarm system|programmable thermostat|ice scraper|standing desk|"
        r"water bottles?|frying pans?|coffee grinders?|plant pots?)\b",
        r"stainless steel|blade|carbon|temperature|adjustable|drink\w*|door|vacuum|ceramic|ice|insulated|"
        r"wh·h|compact|cordless|one.button|wireless|electric|lightweight|battery|alarms?",
    ),
})
groups = {rule: tuple(re.compile(piece) for piece in signals) for rule, signals in groups.items()}
context_holds = json.loads((out/"stocked-product-context-holds.json").read_text())
field_conflict = re.compile(r"^(?:games?|comics/game)(?:/|$)", re.I)
counts, bins, audit = Counter(), defaultdict(list), {}
source_line_by_id = defaultdict(list)
risky = set()

for line, raw in enumerate(source.open(), 1):
    row = json.loads(raw)
    native = row["native_id"]
    if native in excluded:
        counts["already_decided_rows"] += 1
        continue
    title, pitch = (normalize(row.get(field) or "") for field in ("title", "pitch"))
    category = normalize(row.get("category") or "")
    alternatives = row.get("alternate_offer_texts", [])
    all_copy = " ".join((title, pitch, normalize(json.dumps(alternatives, ensure_ascii=False))))
    if guard.search(all_copy):
        risky.add(native)
    matches = []
    if len(pitch) >= 48 and not field_conflict.search(category) and not guard.search(all_copy):
        for rule, (where, item, detail) in groups.items():
            if not where.search(category):
                continue
            named = item.search(pitch)
            corroboration = next((w for w in detail.finditer(pitch)
                if named and (w.end()<=named.start() or w.start()>=named.end())), None)
            if not named and (title_named := item.search(title)):
                meaningful_words = set(re.findall(r"[a-z]{4,}", title_named.group()))
                if meaningful_words & set(re.findall(r"[a-z]{4,}", pitch)):
                    named, corroboration = title_named, detail.search(pitch)
            if corroboration:
                matches.append((rule, named.group(), corroboration.group()))
    source_line_by_id[native].append((row["canonical_url"], row["launch_utc"], matches[0][0] if len(matches)==1 else None))
    if len(matches)==1:
        counts["matched_pitch_rows"]+=1
    if len(matches) != 1 or native in audit:
        continue
    rule, named, detail = matches[0]
    proof = {field: row.get(field) for field in ("platform", "native_id", "title", "launch_utc",
                     "state", "canonical_url", "category", "source_capture", "source_line", "source_row_in_line",
                     "original_row_collection")}
    proof.update(rule=rule, status="excluded_specific_creator_deliverable", 
                 purpose_witness=named, independent_scope_witness=detail, input_line=line,
                 source_frame_ref="agent-work/research/crowdfunding/project-throughput/2026-12-27-200320-crowdfunding-70-kickstarter-language-offers/inputs.json")
    audit[native] = proof

population_root = root / CROWDFUNDING
eligible_stock = set()
named_source_matches = Counter()
for year in {proof["launch_utc"][:4] for proof in audit.values()}:
    ids = {native for native,proof in audit.items() if proof["launch_utc"][:4] == year}
    for path in population_root.glob(f"*/ks-*-{year}.tsv.gz"):
        with gzip.open(path,"rt") as rows:
            found={int(r.split("\t",1)[0]) for r in rows if r[:1].isdigit()} & ids
        eligible_stock.update(found)
        if found:
            named_source_matches[str(path.relative_to(root))] += len(found)
extra_pop = [
    *[path for report_ref,_ in checkpoint_chain(root,previous)
      for path in sorted((root/report_ref.parent).glob("population-novel-*.ndjson.gz"))],
    *population_root.glob("*/kickstarter-native-population-*.json.gz"),
    population_root/"2026-12-25-082912-crowdfunding-60/known-launches-kickstarter-2025.ndjson",
]
for path in extra_pop:
    for row in read(path):
        native = row.get("native_id")
        if native in audit and row.get("launch_utc","")[:4] == audit[native]["launch_utc"][:4]:
            eligible_stock.add(native)
            named_source_matches[str(path.relative_to(root))] += 1
for native, locations in source_line_by_id.items():
    record = audit.get(native)
    if record and (native not in eligible_stock or not
            "2010-01-01" <= record["launch_utc"][:10] < "2026-12-04"):
        counts["held_without_exact_named_launch_in_scope"] += 1
        continue
    if record and str(native) in context_holds:
        counts["held_after_creator_context_check"] += 1
        continue
    if (record and len({(route, launch) for route,launch,_ in locations}) == 1 and
            len({rule for _,_,rule in locations if rule}) == 1 and native not in risky):
        bins[record["rule"]].append(record)
    elif record:
        counts["alternate_scope_or_identity_held"] += 1
rng = random.Random("stocked-creator-products-20261228")
stats = {rule:len(records) for rule, records in bins.items()}
preview = {rule:rng.sample(records,min(25,len(records))) for rule,records in bins.items()}
(out/"stocked-products-audit.json").write_text(json.dumps({
    "input":str(source),"input_sha256":hashlib.file_digest(source.open("rb"),"sha256").hexdigest(),"unique_residual_checked":len(source_line_by_id),
    "skipped":counts,"named_population_sources":named_source_matches,"by_rule":stats,"samples":preview},ensure_ascii=False,indent=2)+"\n")
with (out/"kickstarter-stocked-products-decisions.ndjson").open("w") as stream:
    for row in sorted((row for records in bins.values() for row in records),key=lambda row:row["native_id"]):
        print(json.dumps(row,ensure_ascii=False),file=stream)
print(stats)
