"""Reconcile two archived Kickstarter campaign exports against previously reviewed campaigns."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from review import AMBIGUOUS, PROTECT, REJECT, route, tidy, KS

DIGITAL_PURPOSE = re.compile(
    r"\b(?:fundraising|fitness|parking|language[ -]learning|budget(?:ing)?|accounting|gardening|"
    r"photograph\w*|restaurant|flight|fashion|recruitment|real[ -]estate|news[ -]?(?:site|letter)|"
    r"classifieds|hotel|travel[ -]booking|search[ -]engine|financ\w*|shopping|crowdfunding|"
    r"online[ -]surveys?|price[ -]comparison|community[ -]forum|drupal|wordpress|recipe|job[ -]search|"
    r"dating|fitness|contact[ -]management|energy[ -]monitoring|food[ -]delivery|e[ -]?commerce|"
    r"send[ -]messages?|marketplace|podcast[ -]hosting|doctor|medical|colleges?|universit\w*|"
    r"job[ -]interview|family[ -]history|voter|fund[ -]rais\w*|weather[ -]forecast|"
    r"digital[ -]signage|customer[ -]service|online[ -]courses?|camping[ -]reservations?|"
    r"social[ -]network\w*\s+(?:for|dedicated))\b", re.I,
)
DIGITAL_FORMAT = re.compile(
    r"\b(?:app(?:lication)?s?|sites?|web[ -]?site|software|platform|browser|plugin|online[ -]service)\b",
    re.I,
)
SPECIFIC = re.compile(
    r"\b(?:short[ -]film|feature[ -]film|documentary[ -]film|film\s+documentaire|court[ -]métrage|"
    r"music[ -]video|studio[ -]album|debut[ -]album|vinyl[ -](?:album|record)|musical[ -]performance|"
    r"portrait[ -]photography|photo[ -]?book|food[ -]truck|ice[ -]cream[ -]shop|"
    r"children[’']s[ -]picture[ -]book|poetry[ -]collection|cookbook|"
    r"theatrical[ -]production|dance[ -]performance|graphic[ -]novel|comic[ -]book|"
    r"fountain[ -]pen|automatic[ -]wristwatch|wireless[ -]headphones|bluetooth[ -]speaker)\b",
    re.I,
)
AFFIRMATIVE_FORMAT = re.compile(
    r"\b(?:film|movie|documentary|(?:web|TV|DVD|book)[ -]series|novels?|antholog(?:y|ies)|picture[ -]books?|memoirs?)\s+"
    r"(?:(?:about|by|following|showcasing|that\s+(?:follows|captures|tells|documents)|set\s+in)\b)|"
    r"\b(?:feature[ -]length|animated|narrative|student|independent|fiction|documentary|coming[ -]of[ -]age)"
    r"\s+(?:films?|movies?|novels?|shorts?)\b|"
    r"\b(?:debut|acoustic|studio|vinyl|recording\s+an?|record\s+an?|release\s+an?)\s+(?:albums?|EPs?|LPs?)\b|"
    r"\b(?:enamel|lapel)\s+pins?\b|"
    r"\b(?:automatic|diver|tourbillon|chronograph)\s+(?:watch|timepiece)\b|"
    r"\b(?:bluetooth|wireless|portable)\s+(?:earbuds?|speakers?|headphones?|earphones?)\b|"
    r"\b(?:travel|wireless|solar|USB[ -]?C)\s+(?:battery[ -])?(?:chargers?|charging stations?)\b|"
    r"\b(?:ergonomic|folding|portable|camping)[ -](?:chairs?|stools?|desks?)\b|"
    r"\b(?:artisan|organic|small[ -]batch|homemade|gluten[ -]free|vegan)\s+"
    r"(?:chocolate|tea|bread|coffee|juice|cream|cakes?|sauces?|biscuits?|cheese|foods?|cookies?)\b|"
    r"\b(?:restaurant|bakery|coffee\s+(?:shop|roaster\w*)|food\s+(?:truck|trailer))\s+"
    r"(?:serving|for|in|to\s+serve|that\s+serves)\b",
    re.I,
)
WIDE_GUARD = re.compile(
    r"\b(?:kickstart\w*\s+(?:game|rpg)|toy[ -]soldiers?|playing[ -]cards?|"
    r"recurring[ -]campaign|gaming|dice[ -]towers?|game[ -]?masters?|"
    r"world[ -]generator\w*|hex[ -]based|"
    r"jogo[ -]de[ -]tabuleiro|gdr|jdr|gioco[ -]di[ -]ruolo|jeu[x]?[ -]de[ -]r[oô]le)\b",
    re.I,
)
TABLETOP_FORMAT = re.compile(
    r"\b(?:table[ -]top|board[ -]games?|card[ -]games?|pen[ -]?(?:and|&)[ -]?paper|"
    r"print[ -]?(?:and|&|to)[ -]?play|dice|miniatures?|GM[ -]screen|physical[ -](?:game|edition)|"
    r"for\s+(?:D\s*&\s*D|Pathfinder)|rulebook|hexcrawl|map[ -]maker|map[ -]editor|"
    r"module\s+for|terrain[ -]generation|world[ -]building[ -]tool)\b",
    re.I,
)
DIGITAL_GAME = re.compile(
    r"\b(?:video[ -]games?|PC[ -]games?|computer[ -]games?|multiplayer[ -]online[ -](?:game|RPG)|"
    r"browser[ -]based[ -](?:game|RPG)|mobile[ -]game|MMO(?:RPG)?|"
    r"(?:an?\s+|our\s+)(?:2D|3D|pixel[ -]art|side[ -]scrolling)[ -](?:retro[ -])?(?:platformer|shooter|video[ -]game))\b",
    re.I,
)
GAME_DEVICE = re.compile(
    r"\b(?:Steam(?:[ -]Greenlight)?|Wii(?:[ -]U)?|Xbox|PlayStation|PS[345V]|Nintendo|Unreal[ -]Engine|"
    r"Unity[ -]Engine|iOS|Android|RPG[ -]Maker|keyboard[ -]and[ -]mouse|Windows[ -]PC|"
    r"computer[ -]games?|video[ -]games?|browser[ -]based|online[ -]only)\b",
    re.I,
)
ACTIVE_PUBLICATION = re.compile(
    r"\b(?:publish|print|self[ -]publish|printing|write|writing|illustrat(?:e|ing)|release)\b"
    r".{0,55}\b(?:novels?|memoirs?|poems?|(?:short[ -])?stories|cookbooks?|biograph(?:y|ies)|"
    r"poetry|nonfiction|children[’']s[ -]books?|interview[ -]books?|photography[ -]books?|"
    r"magazines?|comics?|periodicals?|picture[ -]books?)\b",
    re.I,
)
MEDIA_PRODUCT = re.compile(
    r"\b(?:novel|memoir|cookbook|poetry[ -](?:book|collection)|interview[ -]book|"
    r"photography[ -]book|short[ -]stories|photo[ -]?book|documentary|"
    r"feature[ -]film|short[ -]film|stage[ -]play|web[ -]series|music[ -]video|"
    r"studio[ -]album|audio[ -]album|metal[ -]album|photographic[ -]exhibition|"
    r"magazine\s+(?:about|for|on|sur|de)|museum[ -]exhibition)\b",
    re.I,
)
CRAFT_PRODUCT = re.compile(
    r"\b(?:enamel[ -]pins?|festival[ -]poster|fabric[ -]patches|resin[ -](?:cast[ -])?(?:ornaments?|pendants?)|"
    r"(?:fine[ -]art|art[ -]quality|archival|signed|limited[ -]edition|hand[ -]printed|giclée|illustrat\w*|canvas)[ -]prints?|"
    r"hand[ -]?(?:made|crafted|woven|dyed|painted|blown)[ -](?:ceramic\w*|glass\w*|jewell?ery|"
    r"soaps?|candles?|bracelets?|necklaces?|earrings?|bags?|pottery|blankets?|cutlery)|"
    r"organic[ -](?:skin[ -]?care|soap|face[ -]cream)|"
    r"(?:vegan|leather|canvas|travel|foldable|reusable|messenger)[ -](?:bags?|backpacks?)|"
    r"(?:prescription|polarized|polarised|designer|folding)[ -](?:sunglasses|eyeglasses)|"
    r"hand[ -]crafted[ -]skateboard|"
    r"(?:fashion[ -]wear|designer[ -]sunglasses|Christmas[ -]ornaments?|invitation[ -]stationery))\b",
    re.I,
)
SPECIFIC_SERVICE = re.compile(
    r"\b(?:safe[ -]driving|distracted[ -]driving|car[ -]parking|"
    r"recipes?|photo[ -]sharing|fund[ -]raising|sports[ -]training|"
    r"home[ -]security|home[ -]automation|gestur\w*\s+control|"
    r"inventory[ -]management|payment[ -]processing|ticket[ -]sales|"
    r"film[ -]making|video[ -]editing|roof[ -]inspections?|"
    r"crowd[ -]funding|commut\w*|dating|volunteers?|"
    r"job[ -]listings|lab[ -]test\w*|fitness[ -]tracking|baby[ -]monitor|"
    r"learning[ -]languages|farm[ -]management|weather[ -]tracking)\b",
    re.I,
)
MIXED_BUNDLE = re.compile(
    r"\b(?:bundl\w*|along[ -]with|also[ -]includes?|comes[ -]with|bonus[ -](?:game|maps?|rules)|"
    r"(?:play|use)\s+(?:on|with)\s+(?:an?\s+)?(?:maps?|tiles?)|interactive[ -]fiction|"
    r"rules?[ -](?:lite|system)|adventure[ -]paths?|worlds?[ -]for|create[ -]your[ -]own|"
    r"jeu[x]?[ -]de[ -](?:soci[ée]t[ée]|cartes|plateau)|juegos?[ -]de[ -](?:mesa|cartas)|"
    r"table[ -]games?|brettspiel\w*)\b",
    re.I,
)


def exclusion(title, blurb, category):
    if len(title) < 3 or len(blurb) < 27 or len(re.findall(r"[^\W\d_]+", blurb)) < 5:
        return None, "Insufficient creator text"
    combined = title + " " + blurb
    c = category or ""
    if c == "games/video games" and not TABLETOP_FORMAT.search(combined):
        if DIGITAL_GAME.search(combined) and (device := GAME_DEVICE.search(combined)):
            return "E:specified_digital_game", device.group()
    if PROTECT.search(combined) or AMBIGUOUS.search(combined) or MIXED_BUNDLE.search(combined) or WIDE_GUARD.search(combined):
        return None, "Possible game, role-playing, mapping or bundled formats"
    if found := ACTIVE_PUBLICATION.search(blurb) or MEDIA_PRODUCT.search(blurb):
        return "E:explicit_media_deliverable", found.group()
    if found := CRAFT_PRODUCT.search(blurb):
        return "E:explicit_consumer_craft", found.group()
    specific = SPECIFIC.search(blurb) or AFFIRMATIVE_FORMAT.search(blurb)
    if specific:
        return "E:explicit_production_format", specific.group()
    if DIGITAL_FORMAT.search(blurb) and (purpose := DIGITAL_PURPOSE.search(blurb) or SPECIFIC_SERVICE.search(blurb)):
        return "E:specified_non_game_software", purpose.group()
    root = (category or "").split("/", 1)[0].replace("film & video", "film-video")
    if root not in REJECT:
        return None, "Advertised format remains unverified"
    noun = REJECT[root].search(blurb)
    if noun and root in {"film-video", "music", "food", "photography", "theater", "dance", "journalism", "publishing", "comics"}:
        return "E:creator_identifies_" + root, noun.group()
    if not noun:
        return None, "Creator text does not name a distinct deliverable"
    named_item = REJECT[root].search(title)
    if named_item or re.search(r"\b(?:handmade|handcrafted|designed to|specially designed|we make|"
                               r"manufactur\w*|built for|made (?:out|for|from|of|to)|"
                               r"made by|we created|our new|bring to market|first ever)\b", blurb, re.I):
        return "E:stated_purpose_and_product_" + root, noun.group()
    return None, "Noun in description alone leaves the actual deliverable unclear"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def publication_rows(spec, input_rows, known_ids, known_routes):
    by_id = defaultdict(list)
    counters = Counter()
    for native_id, title, raw_start, blurb, category, slug, url, outcome, line in input_rows:
        if native_id in known_ids:
            counters["already_reviewed_native_id"] += 1
            continue
        if not url or not KS.fullmatch(url):
            counters["unusable_canonical_url"] += 1
            continue
        if route(url) in known_routes:
            counters["already_reviewed_legacy_url"] += 1
            continue
        try:
            stamp = (datetime.fromtimestamp(int(raw_start), timezone.utc) if raw_start.isdigit()
                     else datetime.fromisoformat(raw_start))
        except (ValueError, OverflowError, OSError):
            counters["unusable_launch_date"] += 1
            continue
        if not 2010 <= stamp.year <= 2026 or stamp >= datetime(2026, 12, 4, tzinfo=stamp.tzinfo):
            counters["outside_launch_window"] += 1
            continue
        suffix = urlsplit(url).path.strip("/").split("/")[-1]
        if not slug or suffix.lower() != slug.lower():
            counters["route_and_slug_conflict"] += 1
            continue
        if not stamp.tzinfo and (stamp.month, stamp.day) in {(12, 31), (1, 1)}:
            counters["year_boundary_without_utc"] += 1
            continue
        row = dict(platform="Kickstarter", native_id=native_id, launch_year=stamp.year,
                   launch_date=stamp.date().isoformat(), title=tidy(title), canonical_url=url,
                   source_url=f"{spec}#L{line}", source_locator="Archived native Kickstarter launch row",
                   archived_category=category, outcome_as_reported=outcome)
        if stamp.tzinfo:
            row["launch_utc"] = stamp.isoformat().replace("+00:00", "Z")
        else:
            row["launch_date_basis"] = "Published launch_at date. Local year-boundary rows held."
        status, evidence = exclusion(tidy(title), tidy(blurb), category)
        if status:
            row.update(status=status, basis=f"Creator pitch explicitly names the funded format ({evidence}).")
        else:
            row.update(status="U:campaign_type_open", reason=evidence)
        by_id[native_id].append(row)
    reviewed, pending = [], []
    for occurrences in by_id.values():
        row = occurrences[0]
        if len(occurrences) > 1:
            counters["duplicate_rows"] += len(occurrences) - 1
        if len({(route(r["canonical_url"]), r["launch_year"]) for r in occurrences}) != 1:
            row.update(status="U:identity_conflict", reason="Conflicting original route or launch year")
        if len({r["status"] for r in occurrences}) > 1:
            row.update(status="U:evidence_conflict", reason="Different exported versions need comparison")
        (reviewed if row["status"].startswith("E:") else pending).append(row)
    return reviewed, pending, counters


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project-ids", required=True, action="append", type=Path)
    parser.add_argument("--legacy-routes", required=True, type=Path)
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("fragments", nargs="+", type=Path)
    args = parser.parse_args()
    known_ids = {i for path in args.project_ids for i in read_json(path)}
    known_routes = set(read_json(args.legacy_routes))
    rows = [r for f in args.fragments for r in read_json(f)]
    unique_rows = list({r[-1]: r for r in rows}.values())
    reviewed, pending, omitted = publication_rows(args.source_url, unique_rows, known_ids, known_routes)
    result = dict(reviewed=reviewed, pending=pending, omitted=omitted, rows=len(unique_rows),
                  fragment_overlap=len(rows) - len(unique_rows), source=args.source_url)
    args.output.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({**result, "reviewed": len(reviewed), "pending": len(pending)}, ensure_ascii=False))


if __name__ == "__main__":
    main()