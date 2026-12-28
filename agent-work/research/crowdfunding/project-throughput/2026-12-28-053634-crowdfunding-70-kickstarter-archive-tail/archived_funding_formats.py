"""Resolve a held Kickstarter creator offer using the original story and its rewards."""
import re
from fixed_physical_scope import normal, rx


TABLETOP = rx(
    r"table[ -]?top|pen.and.paper|ttrpg|d&d|dnd|dungeons? and dragons|"
    r"adventure module|campaign setting|sourcebooks?|"
    r"game[ -]?masters?|dungeon masters?|encounter tables?|"
    r"board[ -]?games?|card[ -]?games?|dice games?|miniatures?|"
    r"hex[ -]?(?:crawl\w*|maps?|grids?|tiles?)|"
    r"cartograph\w*|map generation|map[ -]?editor|"
    r"print.and.play|printable game|role.playing (?:rules|manual|game in print)"
)
PUBLICATION = rx(
    r"interactive (?:game|story|comic|film|book)|"
    r"long.form game|choose your own adventure|physical game|"
    r"game book|video games?|game design|we also (?:offer|include|make) a game"
)
GAME = rx(
    r"(?:computer|video|pc|console|mobile|indie) games?|"
    r"(?:2d|3d) (?:stealth|action|adventure|puzzle|platform|strategy|survival|role.playing|shooter|fighting)|"
    r"(?:tactical|pixel.art|action|stealth|turn.based|open.world|strategy) (?:j?rpg|platformer)|"
    r"(?:visual novel|metroidvania|roguelike|point.and.click adventure)|"
    r"(?:available|coming|releas\w+|will launch) (?:for|on) (?:mac(?:os)?|windows|steam|pc|nintendo switch)"
)
STORY_GAME = rx(
    r"steam|windows|android|ios|xbox|playstation|nintendo|gamepad|"
    r"keyboard|sprites?|unreal engine|unity (?:engine|game engine)|"
    r"pc version|pc build|digital game|gameplay demo|in.game"
)
DIGITAL_LOT = rx(
    r"steam (?:game |download |beta |activation )?(?:keys?|codes?|versions?|cop(?:y|ies))|"
    r"(?:pc|windows|mac(?:os)?) (?:digital copy|download|game key|build|version)|"
    r"digital (?:pc |windows |mac(?:os)? )?copy(?: of (?:the|our) game)? (?:for|on|via) (?:pc|windows|steam|mac|xbox|playstation|switch)|"
    r"digital pc cop(?:y|ies)|version (?:of the game )?(?:for|on) (?:pc|windows|steam)|"
    r"(?:steam|gog|app store) (?:copy|version)|"
    r"(?:nintendo switch|xbox|playstation) (?:copy|digital code|download key)|"
    r"download key (?:for|on|via) (?:steam|pc|playstation)"
)
SCREEN_PRODUCTION = rx(
    r"short (?:film|documentary)|feature.length (?:film|documentary)|"
    r"documentary (?:film|series|short)|"
    r"(?:independent|animated|narrative|student) (?:short film|feature film)|"
    r"(?:film festival|feature film|comedy web series|documentary about)"
)
SCREEN_PROCESS = rx(
    r"(?:post.production|principal photography|shooting schedule|"
    r"cinematography|camera equipment|film crew|"
    r"filming (?:took|starts?|schedule|locations?|budget)|film festival submissions?)"
)
SCREEN_LOT = rx(
    r"(?:copy|download|screening|streaming link|dvd|blu.ray) of (?:the|our|this|my) (?:finished )?(?:short |feature )?(?:film|documentary)|"
    r"(?:digital copy|download|dvd) of (?:the|our|this|my) (?:first |pilot )?episode|"
    r"(?:private|premiere|festival) screening of (?:the|our|this|my) (?:finished )?(?:short |feature )?(?:film|documentary)|"
    r"(?:your name|credited) in the (?:film|end) credits"
)
BOOK = rx(
    r"children.s (?:picture )?book|poetry (?:book|collection)|"
    r"historical novel|science fiction novel|debut novel|"
    r"collection of (?:short stories|essays|poems|photographs)|"
    r"(?:travel|personal|illustrated) memoir|cookbook|graphic novel|"
    r"(?:music|artist|sports|family) memoir"
)
BOOK_WORK = rx(
    r"manuscript|illustrat(?:or|ions?)|book design|copy.editing|"
    r"offset print\w*|went to press|bookbinding|book layout|"
    r"edition of \d+ copies|chapter\s+\d+|paperback|hardcover"
)
BOOK_LOT = rx(
    r"(?:signed|softcover|hardcover|hardback|paperback|physical|digital|printed) cop(?:y|ies) (?:of (?:the|my|our|this) )?(?:book|novel|memoir|cookbook|anthology)|"
    r"(?:a|one) (?:signed )?(?:hardcover|paperback|hardback) (?:edition|copy)|"
    r"\b(?:ebook|e.book|kindle) (?:edition|version|download)\b"
)

def classify(row):
    title, pitch, story = (normal(row[key]) for key in ("title", "blurb", "story"))
    rewards = " ".join(normal(reward) for reward in row["rewards"])
    if len(story) < 220 or len(rewards) < 40:
        return None
    intro = title + " " + pitch + " " + story[:850]
    text = intro + " " + story + " " + rewards
    if TABLETOP.search(text):
        return None
    formats = [("archived_digital_game_and_named_delivery_platform", GAME, STORY_GAME, DIGITAL_LOT)]
    if not PUBLICATION.search(text):
        formats += [
            ("archived_screen_production_and_named_viewing_reward", SCREEN_PRODUCTION, SCREEN_PROCESS, SCREEN_LOT),
            ("archived_reading_edition_and_edition_reward", BOOK, BOOK_WORK, BOOK_LOT),
        ]
    results = []
    for rule, offer, process, lot in formats:
        matches = offer.search(intro), process.search(story), lot.search(rewards)
        if all(matches):
            results.append((rule, tuple(
                m.string[max(0, m.start() - 30):m.end() + 40] for m in matches
            )))
    return results[0] if len(results) == 1 else None
