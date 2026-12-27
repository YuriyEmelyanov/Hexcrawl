"""Resolve protected Kickstarter pitches only when the funded deliverable is explicitly digital."""
import re
from review_csv import MIXED_BUNDLE, WIDE_GUARD
import review_join

FORMAT = re.compile(r"\b(?:video[ -]?games?|computer games?|PC games?|mobile games?|(?:2D|3D|pixel art|side[ -]scrolling) (?:action |adventure )?(?:platformers?|shooters?|puzzle games?)|visual novels?|MMORPG|space simulator|dungeon[ -]crawler)\b", re.I)
DELIVERY = re.compile(
    r"\b(?:for|on|to|via|available on|release on|play on|compatible with|ported to)\s+"
    r"(?:Steam(?: Greenlight)?|Windows|(?:the )?PC|(?:the )?Mac|Linux|iOS|Android|"
    r"(?:the )?Xbox(?: One| 360)?|(?:the )?PlayStation(?: [345]| Vita)?|PS[345V]|"
    r"(?:the )?(?:Nintendo )?(?:Wii U|Wii|3DS|Switch))\b|\b(?:Steam Greenlight|"
    r"App Store|Google Play Store|PlayStation Network|Xbox Live Arcade|"
    r"keyboard and mouse|mouse and keyboard|HTML5 browser game)\b", re.I)
PHYSICAL_AMBIGUITY = re.compile(r"\b(?:table[ -]top|board[ -]?game|board[ -]game|card[ -]?game|"
    r"tokens?|miniatures?|GM[ -]screen|physical[ -](?:game|edition)|print[ -](?:and[ -])?play|"
    r"virtual[ -]tabletop|Foundry VTT|Roll20|mod(?:ule)? for|maps? for|map[ -]?editor|"
    r"map[ -]?generat\w*|hex[ -]crawl|hex[ -]grid|hexcrawl|"
    r"(?:pen|pencil) and paper|Dungeons (?:and|&) Dragons|D\s*&\s*D|"
    r"Pathfinder|LARP|dice|paper maps?|map pack|printed maps?|board\s+with)\b", re.I)


def exclusion(title, pitch, category):
    if (category or "") not in {"games/video games", "games/mobile games", "technology/apps"}:
        return None, "outside positive ruling categories"
    content = title + " " + pitch
    if len(pitch) < 35 or not re.search(r"\b(?:video|computer|mobile|release|game|platformer|simulator|play)\b", pitch, re.I):
        return None, "short or insufficient original pitch"
    if any(p.search(content) for p in (MIXED_BUNDLE, WIDE_GUARD, PHYSICAL_AMBIGUITY)):
        return None, "protected mixed, physical or mapping signal"
    if (format_match := FORMAT.search(pitch)) and (delivery_match := DELIVERY.search(pitch)):
        return "E:specified_digital_game_distribution", f"{format_match.group()} | {delivery_match.group()}"
    return None, "delivery or funded product not established"


if __name__ == "__main__":
    review_join.exclusion = exclusion
    review_join.main()
