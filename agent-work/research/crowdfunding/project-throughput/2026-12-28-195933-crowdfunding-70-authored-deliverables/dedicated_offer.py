"""Recognize dedicated non-RPG outputs with two attributable source witnesses."""
from creator_scoped_formats import clean, excerpt, words, PENDING, MIXED
from creator_platform import TABLETOP

# Every expression describes a particular output or a particular work process.
# Campaign and category identity alone cannot activate a rule.
CUES = {
    "wordpress_ecommerce_extension": (
        r"wordpress (?:plugin|extension)|woocommerce (?:plugin|extension)|wpgraphql extension",
        r"woocommerce|wordpress dashboard|product catalog|checkout|shopping cart|storefront|"
        r"querying (?:woo|wp)|graphql (?:schema|queries?)",
    ),
    "fixed_film_or_episodic_screen_work": (
        r"(?:web|television|tv|comedy|drama|mini)[ -]series|short film|feature film|"
        r"film documentary|documentary film|documentary series|animated short",
        r"episodes?|film crew|cast members|director of photography|shooting schedule|"
        r"post[ -]production|filming|film festivals?|dvd|screenings?|movie tickets?|"
        r"seasons? [1-9]|sounds? mix\w*",
    ),
    "recorded_music_or_remaster": (
        r"named album|(?:remix\w*|remaster\w*) (?:of |and )?(?:[\w’'-]+ ){0,5}(?:album|record|lp|cd)|"
        r"(?:debut|first|second|third|next|fourth|new|live|studio|full[ -]length) (?:album|ep)|"
        r"recording (?:of |our |my )?(?:an? )?(?:album|ep|cantata)",
        r"tracks?|cds?|vinyl|mastering|remaster\w*|recording studio|studio time|"
        r"pressing|album art|album cover|audio (?:engineer|recording|mixing)|music production",
    ),
    "linear_reading_or_fixed_visual_work": (
        r"coloring book|colouring book|book of essays|cookbook|poetry collection|"
        r"children.s picture book|historical novel|graphic novel|comic book|"
        r"(?:cities|city|landmark|pixel|photo|art|silkscreen|screenprinted|risograph) posters?",
        r"paperbacks?|hardcovers?|ebooks?|epub|isbn|illustrat\w*|cover art|"
        r"print (?:the book|run)|copies of the (?:book|poster)|(?:signed|printed) cop(?:y|ies)|"
        r"pixels?|print size|paper stock|framing|wall (?:art|print)",
    ),
    "physical_camera_and_phone_equipment": (
        r"(?:camera|dslr|gopro) (?:lenses?|rigs?|gimbals?|sliders?|mounts?|straps?)|"
        r"(?:smartphone|iphone|phone) (?:cases?|docks?|chargers?|stands?|mounts?)|"
        r"(?:wide.angle|bokeh|portrait|camera|petzval) (?:control )?lens",
        r"focal length|aperture|focus ring|bokeh|camera mount|phone (?:model|screen)|"
        r"protect(?:s|ion|ive)|compatible with|suction cup|(?:\d+(?:\.\d+)?)\s?mm|"
        r"volt\w*|amps?|ma?h|usb|ports?|charging",
    ),
    "physical_clothing_or_single_purpose_wearable": (
        r"down beanies?|wool beanies?|fashion backpacks?|running shoes?|hiking boots?|"
        r"vegan sneakers?|merino socks|compression socks|bamboo socks|swimwear collection|"
        r"weatherproof jackets?|rain jackets?|wool coats?|cycling jerseys?",
        r"wool|cotton|fleece|insulation|goose down|waterproof|fabrics?|siz(?:e|ing)|"
        r"stitch\w*|linings?|insole|sole|laces?|textile\w*|seams?",
    ),
    "single_purpose_kitchen_item": (
        r"cocktail measure|cocktail (?:jiggers?|shakers?|spoons?)|espresso grinders?|"
        r"coffee (?:grinders?|drippers?|brewers?)|kitchen scales?|sous.vide (?:cooker|machine)|"
        r"bread (?:knives|makers)|pizza ovens?|stainless steel (?:pans?|pots?)",
        r"reusable|measuring|stamp\w*|temperature|grind\w*|stainless steel|"
        r"recipe|bartend\w*|chamber|ounce|batter\w*|electric\w*|brewing|pouring",
    ),
}
RULES = {kind: tuple(map(words, patterns)) for kind, patterns in CUES.items()}
CREATOR = words(r"we |our |my |buy |you |help |bringing |bring |support |introduc\w*|creating |"
                r"making |this project|this product|kickstarter|backers?|fund\w*|campaign ")
SCOPE_HOLD = words(r"audio drama|audio series|podcast|mp3|rolling dice|bestiary|companion (?:game|adventure|maps?)|variant rules|game world|"
                   r"narrative game|player characters?|campaign guide|game system|adventure game|"
                   r"customizable maps?|mapping (?:app|kit|tool)|hexagons?")

def dedicated_offer(row):
    title, pitch, story = (clean(row[field]) for field in ("title", "blurb", "story"))
    rewards = " ".join(map(clean, row["rewards"]))
    entire = " ".join((title, pitch, story, rewards))
    if PENDING.search(entire) or MIXED.search(entire) or SCOPE_HOLD.search(entire):
        return None
    if len(story) < 120 or not CREATOR.search(pitch + " " + story[:1200]):
        return None
    combined = title + " " + pitch
    matches = {}
    for kind, (object_pattern, use_pattern) in RULES.items():
        first = object_pattern.search(combined)
        if not first or words(r"compatible with|work\w* with|supports?|for use with|does not require").search(combined[max(0, first.start() - 26):first.start()]):
            continue
        other = use_pattern.search(rewards) or use_pattern.search(story)
        if not other or other.group().casefold() in first.group().casefold():
            continue
        matches[kind] = [excerpt(first), excerpt(other)]
    if len(matches) != 1:
        return None
    kind, evidence = next(iter(matches.items()))
    return dict(rule="creator_dedicated_offer_" + kind, evidence_terms=evidence,
                offer_evidence=evidence[0], production_detail=evidence[1])

# Distinguish purpose-built computer executables from virtual tabletops,
# map editors, adaptations with a physical rules pack, and companion books.
COMPUTER_PLAY = words(
    r"(?:first|third)[ -]person (?:shooter|platformer|brawler|stealth game|"
    r"video game|adventure game|puzzle game|rpg)|"
    r"pixel.art (?:platformer|game)|single.player (?:pc|computer|console|video) game|"
    r"point.and.click (?:adventure|puzzle game)|"
    r"metroidvania|turn.based (?:strategy video game|rpg for pc)|"
    r"2d (?:action |adventure )?platformer|3d (?:action |adventure )?platformer|"
    r"16[ -]bit (?:action |retro )?platformer|"
    r"action.adventure video game|first.person (?:sci.fi |survival )?horror game|"
    r"strategy pc game|open.world video game|vr (?:adventure|puzzle|action) game|"
    r"video.game (?:for|set in|about)"
)
COMPUTER_DISTRIBUTION = words(
    r"(?:game|demo|release|available|download|copy|version|build|runs?|coming|playable) "
    r"(?:of the game )?(?:for |on |via )?(?:the )?"
    r"(?:steam|gog|windows pc|windows and mac|pc and mac|pc,? mac|"
    r"windows and linux|windows,? mac|playstation \d|xbox (?:one|360)|"
    r"nintendo (?:switch|wii u)|oculus rift|google play|app store)|"
    r"(?:on|for|via) (?:steam|gog|windows,? mac|pc and mac|playstation \d|"
    r"xbox (?:one|360)|nintendo (?:switch|wii u)|oculus rift)|"
    r"(?:steam|gog) (?:key|greenlight|release|download)|"
    r"(?:steam|app store) (?:version|page)|"
    r"drm.free (?:copy|download|version|release)|"
    r"windows build|steam early access"
)
EXECUTABLE = words(
    r"playable demo|alpha build|beta build|development build|controller support|"
    r"keyboard controls|mouse and keyboard|gameplay (?:demo|trailer|footage)|"
    r"unity 3d|unity engine|unreal engine|steam greenlight|"
    r"compatible with (?:windows|macos|linux)|"
    r"16[ -]bit pixel art|sprite animations?|screen controls?|"
    r"playstation store|xbox live|rendering engine|"
    r"pc port|console port|windows pc|steam (?:key|achievement)|"
    r"pc,? mac,? and linux|pc,? mac,? linux"
)
COMPUTER_HOLD = words(
    r"book|board|tabletop|pen.and.paper|physical rules|game master|coordina\w* grid|"
    r"map[ -]?mak\w*|world editor|map editor|world generation tool|"
    r"user.generated maps|level editor|server hosting|audio drama|"
    r"appli\w* for creating|game development tool|portable console|tournament"
)

def executable_delivery(row):
    title, pitch, story = (clean(row[field]) for field in ("title", "blurb", "story"))
    rewards = " ".join(map(clean, row["rewards"]))
    independent = " ".join((story, rewards))
    if TABLETOP.search(title + " " + pitch + " " + independent):
        return None
    if COMPUTER_HOLD.search(title + " " + pitch + " " + rewards):
        return None
    main = COMPUTER_PLAY.search(title + " " + pitch + " " + story[:750])
    deliver = COMPUTER_DISTRIBUTION.search(rewards) or COMPUTER_DISTRIBUTION.search(story)
    runtime = EXECUTABLE.search(story)
    if not (main and deliver and runtime) or runtime.group().casefold() == deliver.group().casefold():
        return None
    if (deliver.string is story and runtime.start() < deliver.end()
            and deliver.start() < runtime.end()):
        return None
    terms = [excerpt(m).strip() for m in (main, deliver, runtime)]
    return dict(rule="creator_distributed_computer_executable",
                evidence_terms=terms, offer_evidence=terms[0], production_detail=terms[1])
