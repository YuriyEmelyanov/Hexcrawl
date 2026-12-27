"""Use matching funded media formats, product specifications and author descriptions."""
import re

from review_csv import MIXED_BUNDLE
from review_creator_offer_v3 import ADDITIONAL_HOLD
from review_creator_offer_v4 import TABLETOP
from review_feb2026_native_snapshot import HOLD, RPG


def pattern(expression):
    return re.compile(expression, re.I)


HOLD_PROJECT = pattern(
    r"\b(?:role[- ]?playing|live action role[- ]?play|table[- ]?top|table[- ]?topper|"
    r"campaign setting|sourcebooks?|rulebooks?|handbook for players|"
    r"game boards?|war ?games?|game system|hexcrawls?|wargaming|"
    r"adventures? for .{0,14}players|interactive (?:experience|story|comic|film|book|map)|"
    r"companion (?:game|setting|module)|spin[- ]off game|extends? (?:a|the|our) game|"
    r"old school renaissance|pen[- ]and[- ]paper|dice rolls?|roll[ -]tables?|"
    r"storytelling game|twine|gamebook|GMs?|player aid|terrain tiles?|"
    r"map of the world|sandbox|modular terrain|gameplay|gaming product|"
    r"gioco di ruolo|jeu de r[oô]le|juego de rol|rollenspiel|rolspel|jogo de (?:pap[ée]is|interpreta[cç][aã]o))\b"
)

FILM_TITLE = pattern(r"\b(?:short film|feature film|indie film|documentary|animated (?:short|film)|"
                     r"film series|original film|pilot episode|television pilot|cortometraje|"
                     r"court[- ]m[ée]trage|Kurzfilm|Dokumentarfilm|long[- ]m[ée]trage)\b")
FILM_PITCH = pattern(r"\b(?:cinematograph\w*|film festival|screenplay|director of photography|"
                     r"cast and crew|behind the scenes|post[ -]production|"
                     r"filming (?:in|on location|will)|follows? (?:the |a |an |two |three |our |my )|"
                     r"tells? the (?:real |true |untold )?story of|film (?:set in|about|starring|following|written)|"
                     r"film is (?:about|a story|written|produced)|documentary (?:film|about|on |will)|"
                     r"pel[ií]cula|rodaje|tournage|acteurs? principaux?|Dreharbeiten)\b")

PUBLICATION_TITLE = pattern(r"\b(?:poetry (?:book|collection|anthology)|(?:photo|recipe|coffee table|picture|"
                            r"children.s picture|cook|comic) book|graphic novel|literary anthology|traditional cookbook|"
                            r"memoir|autobiography|photobook|poetry chapbook|"
                            r"livre de (?:cuisine|po[eé]sie)|Kochbuch|Bildband|libro de (?:recetas|poemas))\b")
PUBLICATION_PITCH = pattern(r"\b(?:[0-9]+[+ -]*pages?|first print run|written by|edited by|"
                            r"illustrat(?:ed|ions?) by|readers?|paperback|hardcover|"
                            r"ISBN|publishing|self[- ]?publish\w*|printed (?:in|on)|"
                            r"poems?|recipes?|photographic portraits?|essays|[0-9]+ illustrations?|"
                            r"p[aá]ginas|recetas|poemas|gedichte|kochrezepte|[0-9]+ Seiten)\b")

AUDIO_TITLE = pattern(r"\b(?:original music album|debut album|studio album|full[- ]length album|"
                      r"vinyl album|double vinyl|[0-9]+[- ]track (?:album|EP)|"
                      r"radio documentary|audio documentary|album de m[uú]sica|Musikalbum)\b")
AUDIO_PITCH = pattern(r"\b(?:songs?|vocals?|singer|bass guitar|audio mixing|studio time|"
                      r"mix(?:ed|ing) by|master(?:ed|ing) by|pressed on vinyl|pressing plant|"
                      r"audio tracks?|LP record|touring band|recorded (?:at|in|by)|musicians?)\b")

HARDWARE_TITLE = pattern(r"\b(?:laser engravers?|SSD enclosures?|microphones?|video projectors?|"
                         r"office chairs?|bicycle racks?|sleeping bags?|portable coffee makers?|"
                         r"external batteries|dash[- ]?cams?|camera tripods?|air purifiers?|"
                         r"headphones?|earbuds?|camping tents?|solar generators?|"
                         r"power banks?|soldering irons?|heart rate monitors?|"
                         r"espresso machines?|drip coffee makers?|wristwatches?|"
                         r"washing machines?|vacuum cleaners?|camera lenses?)\b")
HARDWARE_PITCH = pattern(r"\b(?:[0-9]+(?:\.\d+)?\s*(?:mAh|watts?|lumens?|Wh|dB|GHz|TB|mm|lbs)|"
                         r"Bluetooth [0-9]|dual microphones?|USB[- ]C charging|"
                         r"water[- ]proof|noise cancel+ing|optical zoom|"
                         r"movement with [0-9]+ jewels?|body made of|made of (?:carbon fiber|stainless steel)|"
                         r"stereo sound|stainless steel (?:frame|blade|case)|"
                         r"rechargeable (?:battery|light)|interchangeable (?:lenses|filters|wheels))\b")

FORMATS = (
    ("motion_picture", ("film & video/", "film & video", "art/video art"), FILM_TITLE, FILM_PITCH),
    ("authored_publication", ("publishing/", "art/books", "photography/", "comics", "journalism/"), PUBLICATION_TITLE, PUBLICATION_PITCH),
    ("music_or_audio", ("music/", "music", "journalism/audio"), AUDIO_TITLE, AUDIO_PITCH),
    ("consumer_hardware", ("design/", "technology/", "crafts/", "fashion/"), HARDWARE_TITLE, HARDWARE_PITCH),
)


def rule(title, pitch, category):
    if len(pitch) < 27 or len(pitch.split()) < 4:
        return None, None
    combined = title + " " + pitch
    if any(guard.search(combined) for guard in (HOLD, RPG, HOLD_PROJECT, ADDITIONAL_HOLD, MIXED_BUNDLE, TABLETOP)):
        return None, None
    for label, prefixes, title_rule, pitch_rule in FORMATS:
        if category.startswith(prefixes) and (name := title_rule.search(title)) and (detail := pitch_rule.search(pitch)):
            return "E:creator_corroborates_" + label, f"{name.group()} | {detail.group()}"
    return None, None
