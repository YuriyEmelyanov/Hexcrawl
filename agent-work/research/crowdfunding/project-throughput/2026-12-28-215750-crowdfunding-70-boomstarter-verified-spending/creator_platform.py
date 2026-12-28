"""Resolve a digital game when original creator text and a PC/console delivery agree."""
import re
import unicodedata


def pattern(terms):
    return re.compile(r"\b(?:" + terms + r")\b", re.I)


DIGITAL = pattern(r"video games?|computer games?|pc games?|console games?|mobile games?|"
                  r"playstation [345]|xbox (?:360|one|series)|nintendo (?:switch|3ds|wii)|"
                  r"(?:2d|3d) (?:platformer|shoot.em.up|metroidvania)|"
                  r"pixel.art (?:platformer|video game)|"
                  r"(?:game|available|releas\w+) (?:for|on) (?:mac(?:os)?|windows|steam|pc)")
MECHANIC = pattern(r"pixel graphics|sprites?|keyboard controls?|gamepad support|"
                   r"handheld console|frame rate|controller support|touch controls?|"
                   r"early access|multiplayer matchmaking|achievements?|"
                   r"steam greenlight|video game engine|unreal engine|"
                   r"pc builds?|windows executables?|downloadable demo|screen controls?")
DELIVERY = pattern(r"steam (?:game |download |beta |activation )?keys?|"
                   r"(?:steam|gog|app store) (?:copy|version)|"
                   r"(?:download|copy|version|build|code|edition) (?:of the game )?(?:for|on) "
                   r"(?:pc|windows|mac(?:os)?|switch|xbox|playstation)|"
                   r"(?:pc|windows|mac(?:os)?) (?:digital copy|download|game key|build)|"
                   r"(?:steam|gog|xbox|playstation|switch) (?:redeemable )?codes?")
TABLETOP = pattern(r"(?:table[ -]?top|pen.and.paper) (?:game|rpg|role[ -]?play\w*|adventure|version|rules?)|"
                   r"ttrpg|hex[ -]?(?:crawl\w*|maps?|grids?|world\w*|tiles?)|"
                   r"regional maps?|wilderness maps?|game[ -]?master\w*|campaign setting|"
                   r"adventure module|cartograph\w*|map[ -]?generat\w*|"
                   r"world[ -]?build\w*|rpg maker|virtual tabletop|"
                   r"physical (?:board|card) game|tabletop (?:stretch goal|add.on)|"
                   r"table[ -]?top rules?|based on (?:the |our |a )?(?:tabletop|board game)|"
                   r"print.and.play|printable miniatures?|physical rule[ -]?book")


def clean(value):
    return " ".join(unicodedata.normalize("NFKC", value or "").split())


def digital_delivery_verdict(row):
    title, pitch, story = (clean(row[field]) for field in ("title", "blurb", "story"))
    rewards = " ".join(map(clean, row["rewards"]))
    opening = " ".join((title, pitch, story[:1800]))
    themed_text = opening + " " + story + " " + rewards
    if not rewards or TABLETOP.search(themed_text):
        return None
    target = DIGITAL.search(opening)
    delivery = DELIVERY.search(rewards)
    mechanic = MECHANIC.search(story)
    if not (target and delivery and mechanic):
        return None
    safe = {key: value for key, value in row.items() if key not in {"blurb", "story", "rewards"}}
    return {**safe, "status": "excluded_verified_original_funded_offer",
            "rule": "creator_lot_for_identified_computer_or_console_game",
            "evidence_terms": [target.group(), mechanic.group(), delivery.group()]}
