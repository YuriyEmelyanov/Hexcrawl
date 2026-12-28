"""Resolve a retained Kickstarter offer using the original creator story and public pledges."""
from collections import Counter
import json
from pathlib import Path
import random
import re
import sys
import unicodedata


def norm(text):
    text = unicodedata.normalize("NFKD", text or "").casefold().replace("’", "'")
    return " ".join("".join(c for c in text if not unicodedata.combining(c)).split())


def words(expression):
    return re.compile(r"\b(?:" + expression + r")\b")


OFFER = words(r"raising funds? (?:to|for)|fund(?:ing|s) (?:will|going|goes|go |to|for)|"
              r"kickstarter (?:is|campaign|money|funds|pledges)|help (?:me|us) (?:to )?"
              r"(?:produce|finish|release|record|shoot|print|publish|bring|make|complete|create|film|install|establish|open|buy|build|renovate)|"
              r"money (?:raised|will go|will cover|will help)|your (?:support|pledge|contribution) (?:will|helps|goes)|"
              r"(?:we|i) (?:need|plan|want|hope|aim) to (?:produce|finish|release|record|shoot|print|publish|make|"
              r"complete|manufacture|film|open|build|renovate|buy)|(?:we are|we're|i am|i'm) (?:raising|funding|producing|"
              r"shooting|recording|making|printing|publishing|filming|releasing|manufacturing)|"
              r"(?:pour financer|financer la production|collecter des fonds|financiacion para)")
TABLE = words(r"table[ -]?top|role[ -]?play\w*|ttrpg\w*|rpg\b|game.?book|point.?crawl|hex[ -]?(?:crawl\w*|map\w*|grid\w*)|"
              r"board ?games?|card games?|playing cards?|tarot|oracle cards?|gaming miniature\w*|"
              r"dungeons? (?:and|&) dragons|d\s*&\s*d|dnd|game masters?|dungeon master|campaign setting|adventure module|"
              r"game manual|rulebook|playtest\w*|terrain tiles?|map (?:pack|maker|generator|editor)|"
              r"cartography software|worldbuilding (?:game|toolkit|software)|jeu de role|juegos? de rol|"
              r"choose your own (?:adventure|story)|interactive (?:novel|fiction|book|film)")
MIXED = words(r"we will also (?:make|produce|publish|release|manufacture) (?:a|our|an)|"
              r"includes? (?:the |our |a |an )?(?:full |new )?(?:game|adventure module)|"
              r"(?:wdw|origins|gen con|pax unplugged)|additional games? as|"
              r"the game soundtrack|soundtrack (?:to|for|from) (?:the|our|my) (?:game|video game)")
GAME = words(r"video games?|videogames?|game developers?|game engine|our (?:new )?game|gameplay|gamers?")
FULFIL = words(r"receive|includes?|get (?:a |one |the |your )|copy|copies|download\w*|signed|edition|tickets?|"
                r"admission|your own|shipp?\w*|delivered|reservation|livraison|exemplaires?|telecharg\w*")
SPECS = {
    # Each tuple is a funded output, a production/operating detail and evidence that the object itself is supplied.
    "linear_film_production": (
        r"documentary (?:film|feature|short|series)|short documentary|feature length documentary|a documentary (?:about|on|following)|"
        r"feature[ -]length film|independent film|short film|feature film|film production|animated (?:short|feature|film)|"
        r"music video|web series|documentary|court[ -]metrage|film documentaire",
        r"camera crew|film crew|principal photography|on.location shoot|editing the film|cinematograph\w*|"
        r"film festival|shooting schedule|casting|post[ -]production|film school|film screening|"
        r"cast and crew|behind.the.scenes|sound mix|color grad\w*|screenplay",
        r"screening|digital download of (?:the|our|my) film|film download|dvd|blu[ -]ray|movie ticket|"
        r"watch (?:the|our) (?:film|documentary|movie)|film credits|streaming link|private link to (?:the|our) film|"
        r"episode download|all episodes"),
    "music_release_for_listeners": (
        r"new album|first album|second album|debut (?:album|ep|record)|full[ -]length album|studio album|"
        r"vinyl record|new (?:single|ep)|new record|record(?:ing)? (?:an|our|my|a) (?:new )?(?:album|ep|record)|"
        r"(?:an|my|our|the) (?:upcoming |next |new )?(?:album|ep)|disque vinyle|premier album",
        r"recording studio|studio time|mastering|mixing|press(?:ing)? (?:the |our )?(?:vinyl|cds?)|"
        r"(?:songs?|tracks?) (?:on|for) (?:the|our|this|my) (?:album|ep)|engineer|producer|"
        r"instruments?|original songs|musicians?|album art|album cover|"
        r"(?:recording|release) (?:process|date|party)|digital distribution",
        r"digital (?:download|copy|album|release)|cassette|vinyl|cd\b|compact disc|download (?:of |link )?(?:the|our|my|this) (?:album|ep)|"
        r"physical (?:copy|album)|album (?:download|release)"),
    "linear_printed_publication": (
        r"graphic novel|comic books?|children'?s book|picture book|book of poems|book of essays|"
        r"novel(?: for (?:adults|teens))?|poetry collection|short story collection|published memoir|"
        r"photography book|cookbook|art book|artbook|photo book|picturebook|(?:a|the|our|my) (?:new |first |next )?book|"
        r"(?:literary|fiction|culture|fashion|photo) magazine|chapbook|zine|livre illustre|roman graphique",
        r"isbn|book tour|illustrat\w*|copy[ -]editing|literary|printer|proofreading|"
        r"chapters?|manuscript|author|print[ -]run|self[ -]publish\w*|printing costs|publishing costs|"
        r"recipes?|book designer|pages|print edition|paper stock",
        r"signed (?:paperback|hardcover|book|copy|edition)|hardback|hardcover|softcover|paperback|"
        r"printed (?:book|copy|edition|magazine|zine)|digital (?:book|copy|edition)|"
        r"e[ -]?book|physical (?:book|edition|copy)|bookplate|signed comic|"
        r"pdf (?:copy|version|edition)|(?:copy|copies) of (?:the|our|my) (?:book|novel|zine|magazine|comic)"),
    "live_stage_production_for_audience": (
        r"stage production|theatrical production|theatre production|theater production|"
        r"dance performance|dance theatre|puppet show|opera production|ballet production|"
        r"(?:new|original) (?:musical|play|ballet)|production of (?:the|our|a) (?:musical|play|ballet|opera)",
        r"stage|rehears\w*|box office|playwright|choreograph\w*|costumes|scenography|"
        r"performers|audience|cast members|opening night|lighting design",
        r"(?:ticket|tickets) to (?:the|our|a) (?:show|performance|play|musical|production|preview)|"
        r"reserved seats?|admission to (?:the|our) (?:show|performance|premiere)|"
        r"opening night tickets?|closing night tickets?|vip tickets?"),
    "physical_consumer_goods": (
        r"(?:insulated |winter |waterproof |lightweight |heated |breathable |reversible |polarized |"
        r"leather |organic |cotton |recycled |technical |merino |cycling |running ){0,3}"
        r"(?:hoodies?|jackets?|sunglasses|t[ -]shirts?|backpacks?|front.pocket wallets?|fountain pens?|"
        r"bicycle lights?|tote bags?|running shoes|water bottles?|doorbells?|desk lamps?|"
        r"wristwatches?|alarm clocks?|camera lenses|tripods?|ceramic mugs?|watch straps?|enamel pins?|"
        r"phone (?:cases?|docks?|stands?|chargers?)|bicycle helmets?|vacuum cleaners?)",
        r"(?:shipping|manufacturing|production|tooling|prototype) costs?|factory|manufactur\w*|"
        r"production run|tooling|supply chain|product prototype|fabric|cotton|nylon|"
        r"leather|stainless [ -]steel|seams?|ceramic|adjustable|sizes?|technical specs|material",
        r"hoodies?|jackets?|sunglasses|t[ -]shirts?|backpacks?|wallets?|fountain pens?|bicycle lights?|tote bags?|"
        r"running shoes|water bottles?|doorbells?|desk lamps?|wristwatches?|alarm clocks?|camera lenses|tripods?|"
        r"ceramic mugs?|watch straps?|enamel pins?|phone (?:cases?|docks?|stands?|chargers?)|bicycle helmets?|vacuum cleaners?"),
    "physical_food_or_hospitality": (
        r"microbrewery|(?:our|my) brewery|coffee roaster|coffee beans?|bakery|food truck|restaurant renovation|"
        r"open (?:a|our) (?:restaurant|cafe|bakery|brewery)|chocolate bars?|hot sauce|cookery school|artisan cheese",
        r"(?:kitchen|brewing|roasting|commercial|catering) equipment|oven|kitchen refurbish\w*|food safety|"
        r"ingredients|meals|opening hours|brew kettle|coffee roaster|seating area|health permit|delivery of food|"
        r"lease (?:agreement|cost)|roast(?:ing|er)|commercial kitchen|commercial space",
        r"coffee beans?|bag of coffee|chocolate bars?|tasting|dinner for (?:two|four)|meal voucher|"
        r"loaves?|bottles? of (?:beer|hot sauce)|brewery tour|recipe tasting|food voucher"),
    "closed_screen_based_game": (
        r"(?:pc|ps[345]|xbox|android|ios|windows|nintendo switch) (?:video )?games?|video games?|videogames?|"
        r"on (?:steam|playstation \d|nintendo switch|xbox|pc and mac)|for (?:windows|macos|linux|nintendo switch)",
        r"gameplay|game engine|unreal engine|steam greenlight|unity game|pixels?|side[ -]scroll\w*|"
        r"platformer|levels? to play|frame rate|game controller|mouse and keyboard|mobile app",
        r"steam key|steam code|pc download|download the game|digital (?:game|copy of the game)|"
        r"windows version|nintendo switch code|playstation key|drm[ -]free (?:copy|download)"),
}

SPECS = {name: tuple(words(item) for item in terms) for name, terms in SPECS.items()}

NATIVE_FIELDS = ("platform", "native_id", "launch_utc", "canonical_url", "title", "archive_url", "source_sha256",
                 "prior_source_checkpoint", "retained_local_row", "source_category")
PHYSICAL_OBJECTS = SPECS["physical_consumer_goods"][2]
GENERICS = {"book", "books", "music", "record", "film", "documentary", "zine", "restaurant", "bakery"}
REGIONAL = words(r"hex[ -]?(?:crawl\w*|map\w*|grid\w*)|wilderness hex\w*|regional hex\w*|"
                 r"hexagonal (?:tiles?|grid|maps?)|(?:map|travel) by hex\w*")


def scene(pattern, text, near=170):
    for funding in OFFER.finditer(text):
        start = max(0, funding.start() - near // 2)
        end = min(len(text), funding.end() + near)
        window = text[start:end]
        match = pattern.search(window)
        if match:
            return funding.group(), match.group(), start + match.start()
    return None


def decide(row):
    title = norm(row.get("title"))
    pitch = norm(row.get("blurb"))
    story = norm(row.get("story"))
    rewards = [norm(tier) for tier in row.get("rewards") or []]
    others = " ".join(norm(text) for field in ("alternate_blurbs", "alternate_topic_texts", "alternate_reward_texts")
                     for text in row.get(field, []))
    all_text = " ".join([title, pitch, story, *rewards, others])
    if len(story) < 200:
        return None, "insufficient_original_body", None
    if conflict := TABLE.search(all_text) or MIXED.search(all_text):
        return None, "interactive_or_mixed_scope", conflict.group()
    matches = []
    for name, (product, process, tier) in SPECS.items():
        made = scene(product, story)
        detail = process.search(story)
        pledge = next((found for reward in rewards if FULFIL.search(reward) and (found := tier.search(reward))), None)
        in_pitch = product.search(" ".join((title, pitch)))
        if not (made and detail and pledge):
            continue
        if name == "physical_consumer_goods":
            objects = {m.group().rstrip("s") for m in PHYSICAL_OBJECTS.finditer(made[1])}
            if not (in_pitch and objects.intersection(m.group().rstrip("s") for m in PHYSICAL_OBJECTS.finditer(pledge.group()))):
                continue
        elif name == "physical_food_or_hospitality" and not in_pitch:
            continue
        if GAME.search(all_text) and name != "closed_screen_based_game":
            continue
        if not in_pitch and made[1] in GENERICS:
            continue
        matches.append((name, made, detail.group(), pledge.group(), in_pitch.group() if in_pitch else None))
    if len(matches) != 1:
        return None, "conflicting_funded_formats" if matches else "three_independent_offer_witnesses_missing", None
    name, made, detail, pledge, pitch_witness = matches[0]
    proof = dict(rule="retained_original_creator_and_deliverable_" + name,
                 funded_output=made[1], creator_funding_phrase=made[0], creator_offset_normalized=made[2],
                 production_witness=detail, fulfilled_reward=pledge, pitch_witness=pitch_witness)
    return proof, None, None


def run(folder):
    source = folder / "retained-creator-unreviewed.ndjson"
    audit = Counter()
    overrides = json.loads((folder / "retained-format-adjudication.json").read_text())
    by_year = Counter()
    by_rule = Counter()
    verdicts, held, regional = [], [], []
    for line in source.open():
        row = json.loads(line)
        core = {key: row.get(key) for key in NATIVE_FIELDS}
        proof, reason, token = decide(row)
        if proof and str(row["native_id"]) in overrides:
            proof, reason, token = None, "manual_scope_check", overrides[str(row["native_id"])]
        if not proof:
            audit[reason] += 1
            hold = dict(core, reason=reason, evidence_token=token)
            held.append(hold)
            visible_source = " ".join([row.get("title") or "", row.get("blurb") or "", row.get("story") or ""] +
                                      (row.get("rewards") or []))
            if keyword := REGIONAL.search(norm(visible_source)):
                regional.append(dict(hold, regional_token=keyword.group()))
            continue
        verdict = {**core, **proof, "verdict": "excluded", "reason": "Original campaign funds the documented deliverable outside the regional hex exploration scope."}
        verdicts.append(verdict)
        by_rule[proof["rule"]] += 1
        by_year[row["launch_utc"][:4]] += 1
    for name, rows in (("kickstarter-stocked-products-decisions", verdicts),
                       ("retained-creator-story-unresolved", held), ("regional-candidate-triage",regional)):
        with (folder / (name + ".ndjson")).open("w") as stream:
            for r in rows:
                print(json.dumps(r, ensure_ascii=False), file=stream)
    samples = {}
    rng = random.Random(7690)
    for rule in by_rule:
        selected = [r for r in verdicts if r["rule"] == rule]
        samples[rule] = rng.sample(selected, min(30, len(selected)))
    report = dict(verified_source_frame=len(verdicts)+len(held), proposed_verdicts=len(verdicts),
                  rules=dict(by_rule), years=dict(by_year), hold_reasons=dict(audit),
                  explicit_regional_candidates=len(regional), samples=samples)
    (folder/"retained-offer-screen-audit.json").write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n")
    print({k:v for k,v in report.items() if k != "samples"})


if __name__ == "__main__":
    run(Path(sys.argv[1]))
