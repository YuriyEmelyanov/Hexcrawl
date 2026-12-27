"""Reconcile explicit creator offers against the saved native Kickstarter archive cache."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import hashlib
import json
from pathlib import Path
import random
import re
import sqlite3
import unicodedata
from urllib.parse import urlsplit

# These cases need a full page or rulebook even when the headline suggests a different medium.
HOLD = re.compile(
    r"\b(?:ttrpg|rpg|rpgs|jdr|d20|5e|d\s*&\s*d|dnd|table[- ]?top|hex(?:crawl\w*|agons?\w*|es|grid)|"
    r"role(?:[ -]?play\w*|[ -]playing)|hexcrawl|sandbox|old school renaissance|osr|shadowdark|m[öo]rk borg|"
    r"pathfinder|fate core|savage worlds|role[- ]playing|rollenspiel|jeux? de r[ôo]le|juegos? de rol|"
    r"campaign setting|adventure module|gamemaster|game master|dungeon master|d[ée]s poly[èe]driques|"
    r"cartograph\w+|hexagonal|map[ -]?making|region(?:al)? maps?|overland|world map|terrain tiles?|"
    r"map generation|build your world|world[ -]?building|dungeon tiles?|settlement generator|monster manual|"
    r"bestiary|pointcrawl|map pack|printable maps?|encounter table|dungeon[s]?|dragon[s]?|"
    r"sourcebook|book of maps|playable\s+(?:characters?|adventure)|bonus\s+(?:adventure|rules)|mobilegame|board[ -]?games?|card[ -]?games?|trading card|playing cards?|tarot|oracle deck|choose your own|"
    r"interactive story|gamebook|interactive fiction|gamif\w+|stretch[ -]goals?|additional rewards?)\b",
    re.I,
)

# Category corroborates the exact meaning of a format in the author's own title/pitch.
SPECS = [
    (
        "film_or_documentary_original_subject",
        ("film & video/", "film & video"),
        r"\b(?:short[- ]film|feature[- ](?:length[- ])?film|documentary|docu[- ]series|film pilot|"
        r"animated short|animated pilot|long[ -]métrage|court[ -]métrage|cortometraje|Kurzfilm|cortometraggio)\b",
        r"\b(?:following the|follows (?:a|an|the|one|our|two|three|four|five)\s+\w+|"
        r"(?:documentary|film|short|story|pilot|series) (?:about|on) (?:a|an|the|my|our|[A-Z])\s*\w+|"
        r"story of (?:a|an|the|my|our|two)\s+\w+|portrait of|biograph\w+|"
        r"interviews with|shooting in|cast and crew|behind the scenes of|directed by|written by|"
        r"starring|set in|animated comedy|psychological thriller|filmmakers?|cinematogra\w+|"
        r"post[ -]production|film festival|film school|filmed in|student film|actors?|"
        r"réalis\w+|tournage|película|rodaje|filmagem|drehen|filmprojekt|camera work|crew members?)\b",
    ),
    (
        "explicit_static_publication_format",
        ("publishing/", "comics/", "art/", "photography/"),
        r"\b(?:novel|novella|memoir|poetry|poems|illustrated story|illustrated book|picture book|children[’']s book|"
        r"graphic novel|paperback|hardback|hardcover|art book|artbook|photobook|photography book|"
        r"recipe book|cookbook|comic books?|comic series|comics anthology|longform journalism|"
        r"manga volume|first novel|second novel|prose|short story collection|e[ -]?books?|"
        r"roman graphique|bande dessinée|livre illustré|libro ilustrado|libro de cómic|novela|livro ilustrado|bilderbuch)\b",
        r"\b(?:chapters?|publish\w+|print\w+|illustrat\w+|pre[- ]?order\w*|full[ -]colou?r|"
        r"authors?|readers?|read aloud|autobiograph\w*|translated|narrat\w+|paperback|hardcover|"
        r"copies|pages?|pages illustrated|word[s ]+count|tells? the story|illustration|"
        r"follows the|our protagonist|writing|recip\w+|fiction|poems|"
        r"édition|imprim\w+|d[ée]dicac\w*|ilustra\w+|escritor\w*|edici[oó]n|publica[cç][aã]o|"
        r"verse collection|biograph\w+|chapter book|omnibus|vol\.?\s*\d|issue\s*#?\s*\d)\b",
    ),
    (
        "printed_comic_issue_or_volume",
        ("comics/",),
        r"\b(?:issue|ch\.|chapter|volume|vol\.|one[ -]shot|mini[ -]series|comic|comics|graphic novel|comic book)"
        r"(?:\s*#?\s*\d+|\b)",
        r"\b(?:page\b|pages\b|colour|full[ -]color|comic books?|line[ -]art|artwork|panel[s]?|"
        r"pencil[ls]?|inks|inker|lettering|edition|cover by|variant cover|readers?|authored|"
        r"printing|publication|new stories|anthology|serial\w*|digital comic|print copies|"
        r"autobiograph\w*|tales|comics creator|standard size|comic book artists?|manga)\b",
    ),
    (
        "recorded_concert_music_edition",
        ("music/", "music"),
        r"\b(?:studio album|new album|debut album|first album|second album|third album|"
        r"acoustic album|album|vinyl pressing|\d+[ -]track EP|first EP|debut EP|deluxe EP|our EP|"
        r"live recording|symphony recording|music video|acoustic EP|double LP|vinyl LP|"
        r"album musical|álbum|álbum de estudio|neues Album|liv[eé] album)\b",
        r"\b(?:enregistr\w+|record(?:ed|ing)\w*|songs?|studio|track[s]?|vocal[s]?|"
        r"instruments?|symphon\w+|musicians?|hip.?hop|jazz|piano|guitar|concert[os]?|"
        r"bands?|mixed|mixing|mastering|vinyl|press[ie]ng|mp3|CD|album release|"
        r"audiophile|songwriter|acústic\w+|improvisation|grabaci[oó]n|"
        r"produ[cç][aã]o|Aufnahme|record company|punk|orchestra)\b",
    ),
    (
        "literal_audio_or_video_series_subject",
        ("publishing/radio & podcasts", "journalism/", "film & video/", "technology/web"),
        r"\b(?:podcast|radio series|radio show|youtube series|webseries|web[ -]series|video channel|film series|video podcast)\b",
        r"\b(?:episodes?|interviews?|weekly show|a show about|"
        r"podcast (?:about|for|on|dedicated to)|broadcast|recap|interview hosts?|audio episodes?|videographers?|"
        r"script\w+|show hosts?|journalists?|commentary|radio station|newsrooms?|"
        r"local news|food industry|public broadcasting|audio stories|post[ -]production|scripted comedy)\b",
    ),
    (
        "ordinary_software_identifiable_workflow",
        ("technology/", "design/", "journalism/", "food/", "games/mobile games"),
        r"\b(?:mobile app|app|Android|iPhone|iOS|web app|web platform|website|"
        r"software|browser extension|WordPress|Chrome extension|online platform|mobile application|"
        r"marketplace|aplicación móvil|aplicativo|sitio web|appli mobile|Anwendung)\b",
        r"\b(?:find (?:doctors?|dentists?|plumbers?|parking|local shops?|restaurants?|jobs?|interviews?|cleaners?|rooms?|rentals?|pet sitters?|venues?|freelancers?|bargains?|"
        r"a (?:plumber|dentist|doctor|parking space|babysitter|job|hairdresser|meal|restaurant))|"
        r"book (?:flights?|hotels?|appointments?|doctors?|treatments?|tables?|restaurants?|photographers?|tickets?|rides?)|"
        r"track (?:your |their |my )?(?:expenses|workouts|calories|fitness|sleep|packages|finances|blood sugar|habits|"
        r"steps|periods|medication|invoices)|count calories|"
        r"order (?:food|meals|groceries|takeout|tickets)|food delivery|online ordering|"
        r"medication reminder|meal plan(?:ning|ner)|"
        r"roommat\w+|flight comparison|music streaming|job alerts?|certified translation|pet adoption|"
        r"distance learning|online (?:class(?:es)?|portfolio|school|training|banking|billing)|"
        r"upload (?:your )?(?:photos|pictures|r[ée]sum[ée]|documents)|"
        r"collect payments|send invoices|personal budgeting|inventory manag\w+|voice transcription|"
        r"public transport\w*|course descriptions?|property listing\w*|recogni[sz]e faces|"
        r"job application\w*|bookkeeping|blood pressure|online dating|piano lessons?|"
        r"learn (?:English|French|Spanish|German|Italian|piano|guitar)|"
        r"real estate (?:listings?|agent[s]?|valuations?)|"
        r"school grades|parental controls|screen time|sync(?:hroni[sz]e)? calendar[s]?|"
        r"share (?:recipes|photos|events|presentations)|audio player|symptom check\w+|"
        r"coach (?:clients|athletes)|pet (?:sitting|feeding|health)|lost pets|community volunteers?)\b",
    ),
    (
        "known_physical_device_independent_material_or_use",
        ("design/", "technology/", "crafts/", "fashion/", "photography/", "food/", "art/"),
        r"\b(?:earbuds?|headphones?|wireless speaker|phone holder|battery chargers?|solar (?:panels?|cells?|charger)|"
        r"power bank|bicycle|bike trailer|bike lights?|bicycle helmet|"
        r"parachute|toothbrush|phone stands?|phone case|action camera|water filter|"
        r"dashboard camera|car charger|desk lamp|doorbells?|garage door|motion sensor|light bulbs?|"
        r"smartwatch|wristwatch|sleep mask|rucksack|backpacks?|laptop stands?|baby monitor|electric scooter|"
        r"projector|lenses|camera tripods?|desk fan|desktop cnc|thermometer|stethoscope|"
        r"portable stove|cooking stove|cutting board[s]?|reusable bottles?|infuser|coffe[eé] grinder|espresso machine|"
        r"corkscrews?|waterproof coat|rain jacket|towel|"
        r"mechanical keyboard[s]?|printer nozzle|electric toothbrush|electric skateboard|"
        r"washing machine|hearing aids?|cookware|light stand|jewelry box|segway|portable bed)\b",
        r"\b(?:alumin\w+|carbon fiber|stainless steel|enamel|silicone|food[ -]grade|polyester|"
        r"Bluetooth|USB(?:[ -]C)?|\d+\s*(?:mAh|watts|mm|dB|cm|hours|lumens|km)|steel|"
        r"charging|charger|detachable|fold(?:s|ing|able)|LED|ambient light|"
        r"strap[s]?|waterproof|water resistant|magnet\w*|battery|"
        r"laser cut|wooden|titanium|glass|brass|ceramic|adjustable|"
        r"connect to|mount(?:ing)?|handmade|fabric|cotton|battery life|on your bike|"
        r"wireless|upcycl\w+|manufactur\w+|cyclists?|maintenance|rain|recharge\w*|buckle[s]?)\b",
    ),
    (
        "physical_local_business_or_service",
        ("food/", "food", "art/", "crafts/", "design/", "technology/", "journalism/"),
        r"\b(?:recording studio|mobile studio|coffe[eé] shop|café|microbrewery|taproom|"
        r"food truck|farm[ -]to[ -]table|restaurant|tea shop|farm stand|"
        r"bakery|bread oven|dairy farm|community garden|farmers[’']? market|"
        r"catering business|artisan bakery|commercial kitchen|art gallery|"
        r"ceramic studio|pottery studio|screen.printing studio|glassblowing studio)\b",
        r"\b(?:opening|open our|open a|start our|started|fund\w*|operat\w+|"
        r"new location|move to|build out|build a|purchase|equipment|furnish\w+|oven|"
        r"coffee beans|launch|community|rent|property|studio space|manufacture|"
        r"meals?|dishes|cafes?|retail|beans|ingredients|pastries|bespoke|local produce|"
        r"our kitchen|ceramic|pottery|handmade|exhibit\w*|in studio|backstage|kitchen|shop locat\w*)\b",
    ),
]
PATTERNS = [(name, prefixes, re.compile(medium, re.I), re.compile(detail, re.I))
            for name, prefixes, medium, detail in SPECS]


def norm(text):
    normalized = unicodedata.normalize("NFKC", text or "").lower().replace("(canceled)", "")
    return " ".join(re.findall(r"[^\W_]+", normalized))


def creator_offer(title, pitch, category):
    if not pitch or len(pitch) < 28 or not category:
        return None
    joined = title + " " + pitch
    if HOLD.search(joined):
        return None
    for name, prefixes, medium, detail in PATTERNS:
        if not category.startswith(prefixes):
            continue
        selected = medium.search(pitch)
        if selected:
            residual = pitch[:selected.start()] + " " + pitch[selected.end():]
        else:
            selected = medium.search(title)
            residual = pitch
        if not selected:
            continue
        supporting = detail.search(residual)
        if supporting:
            return name, selected.group(), supporting.group()
    return None


def make_row(row, decision):
    native_id, title, launched, category, outcome, route, pitch, source, line, member, native_source, corpus = row
    category_rule, funded_offer, corroboration = decision
    out = {
        "platform": "Kickstarter", "native_id": native_id, "title": title,
        "launch_utc": launched, "launch_year": datetime.fromisoformat(launched).year,
        "canonical_url": route, "source_url": source,
        "source_locator": {"archive_member": member, "physical_csv_line": line, "fields": ["name","blurb","category"]},
        "archived_category": category, "outcome_as_reported": outcome, "archive_corpus": corpus,
        "status": "E:creator_explicit_context_" + category_rule,
        "basis": f"Original campaign identifies the offer as {funded_offer!r} and supplies independent context {corroboration!r} in the author pitch.",
        "evidence_terms": [funded_offer,corroboration],
        "creator_pitch_sha256": hashlib.sha256(pitch.encode()).hexdigest(),
    }
    if native_source:
        out["native_evidence_url"] = native_source
    return out


def execute(args):
    with sqlite3.connect(args.cache) as db:
        records = db.execute("SELECT k,title,dt,category,outcome,route,pitch,source,line,archive_member,identity_source,group_name FROM archives").fetchall()
    known = set(json.loads(args.decided_ids.read_text()))
    identities = defaultdict(list)
    paired_text = defaultdict(set)
    routes = defaultdict(set)
    for row in records:
        native_id, title, _, _, _, route, pitch, *_ = row
        if not title:
            continue
        if route:
            routes[urlsplit(route).path.rstrip("/")].add(native_id)
        if pitch:
            paired_text[(norm(title),norm(pitch))].add(native_id)
        if native_id not in known:
            identities[native_id].append(row)
    decisions = []
    audit = {}
    counts = Counter()
    for native_id, cohort in identities.items():
        first = cohort[0]
        if len({(norm(row[1]),row[2]) for row in cohort}) != 1 or len({urlsplit(row[5]).path.rstrip("/") for row in cohort if row[5]}) > 1:
            counts["inconsistent_campaign_identity"] += 1
            continue
        if any((row[5] and len(routes[urlsplit(row[5]).path.rstrip("/")])>1)
               or (row[6] and len(paired_text[(norm(row[1]),norm(row[6]))])>1) for row in cohort):
            counts["possible_alias_or_relaunch"] += 1
            continue
        if any(HOLD.search(row[1]+" "+(row[6] or "")) for row in cohort):
            counts["protected_scope_terms"] += 1
            continue
        ordered = sorted(cohort, key=lambda row: (len(row[6] or ""), row[5] is not None), reverse=True)
        usable = [(row,creator_offer(row[1],row[6],row[3])) for row in ordered]
        matches = [(row,decision) for row,decision in usable if decision]
        if not matches:
            counts["fit_unresolved_by_this_pass"] += 1
            continue
        # A conflicting campaign snapshot is an explicit reason to leave a decision open.
        if len({decision[0] for _,decision in matches})>1 and len({norm(row[6]) for row,_ in matches})>1:
            counts["conflicting_descriptions"] += 1
            continue
        row, selected = matches[0]
        out = make_row(row,selected)
        decisions.append(out)
        audit[native_id] = [row[1],row[6],selected[1],selected[2],row[3]]
        counts[out["status"]] += 1
    decisions.sort(key=lambda row:(row["launch_year"],row["native_id"]))
    args.output.write_text(json.dumps({"rows":decisions,"audit":audit,"counts":counts,"unique_candidates":len(identities)},ensure_ascii=False))
    print(len(decisions),len(identities),dict(counts))
    sample = random.Random(331)
    for group in (k for k in sorted(counts) if k.startswith("E:")):
        subset = [row for row in decisions if row["status"]==group]
        print("\n"+group)
        for row in sample.sample(subset,min(18,len(subset))):
            print(str(row["native_id"])+":"," | ".join(audit[row["native_id"]][:4]))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("cache", type=Path)
    cli.add_argument("decided_ids", type=Path)
    cli.add_argument("output", type=Path)
    execute(cli.parse_args())
