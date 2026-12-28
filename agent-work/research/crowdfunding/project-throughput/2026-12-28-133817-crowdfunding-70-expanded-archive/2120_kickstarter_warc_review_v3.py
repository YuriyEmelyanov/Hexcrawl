"""Conservative extra format rules for original Kickstarter campaign captures."""
from importlib import import_module

baseline = import_module("2120_kickstarter_warc_review").review
import re

# An explicit funded format in the title or creator pitch must be corroborated
# by a distinct concrete term. Guard on the full available narrative and pledges.
HOLD = re.compile(
    r"\b(?:hex(?:es|crawl\w*|agonal\w*|map\w*)?|wilderness|gazetteer|"
    r"rpgs?|ttrpgs?|d\s*&\s*d|dnd|role[ -]?play\w*|gamemasters?|"
    r"game masters?|pathfinder|osr|ose|rollenspiel|jeu(?:x)? de r[ôo]les?|"
    r"cartograph\w*|map(?:s|maker|making|ping)?|campaign settings?|sourcebooks?|"
    r"world[ -]?build\w*|adventure module|adventure supplements?|"
    r"role o[fv]|creation system|rules? supplement|campaign guide|"
    r"choose your own adventure|gamebooks?|dungeons?|"
    r"comes with (?:a|an) (?:game|adventure)|(?:bonus|stretch goal).*?\b(?:trek|setting))\b",
    re.I,
)

FORMATS = (
    ("screen_or_audio_release",
     r"documentary(?: film| series| feature)?|(?:short|feature|student|independent|animated) film|podcast",
     r"screenings?|episodes?|post.production|cinematograph\w*|editing|film(?:ing|makers?)|"
     r"screenplay|director|cast and crew|festival premiere|dvd|digital download|"
     r"microphones?|interviews?|audio recording|broadcast\w*",
     "A campaign-authored screen or audio work plus a concrete production or delivery detail."),
    ("illustrated_publication",
     r"comic (?:book|series)|graphic novel|illustrated (?:children.s )?(?:book|story)|"
     r"picture book|children.s book|photo(?:graphy)? book|zine|sketchbook",
     r"hardcover|paperback|pages|print run|printing|printed|inked|lettering|signed copy|"
     r"edition|character sketches|collection of (?:photograph\w*|illustrat\w*)|bookstore",
     "A campaign-authored illustrated publication plus a concrete physical or editorial deliverable."),
    ("manufactured_household_or_wearable_product",
     r"(?:earbud|cable|cord|drawer) (?:organizer|holder)|"
     r"(?:iphone|tablet|phone|mobile device) (?:charging stand|charger|dock|mount)|"
     r"(?:fitness|activity) tracker|(?:silicone|rubber) wristband|key (?:ring|clip)|"
     r"carabiner|(?:cycling|running) gloves|dog collar|playing card divider|"
     r"dice (?:bag|tray|tower|vault)|playing card (?:case|holder|tuck box)|"
     r"camera (?:filter|lens|strap|bag|mount)|optical filters?|jigsaw puzzles?",
     r"silicone|aluminium|aluminum|titanium|wood(?:en)?|glass|leather|stitch\w*|"
     r"resin|machined|magnetic|magnet|clamps?|fold(?:ing|s)|adjustable|"
     r"polycarbonate|screws?|mounts?|cables?|connector|charger|velcro|nylon|custom fit",
     "A specified physical object with an independently identified component, material or assembly detail."),
    ("commercial_or_community_venue",
     r"(?:board[ -]?game|gaming) caf[ée]|coffee shop|(?:gaming|games) convention|"
     r"food truck|restaurant|community (?:vegetable )?garden|art exhibit(?:ion)?|arcade venue",
     r"opening|host|build(?:ing)?|venue|tickets?|roast\w*|"
     r"event|premises|locations?|kitchen|meals?|menu|equipment|visitors?|participants?|"
     r"seeds?|plant(?:ing|s)|growing|gallery",
     "A commercial, cultural or community venue together with its actual operating or event activity."),
    ("fixed_card_dice_or_sports_game",
     r"(?:card|party|dice|trivia|board|drinking|dexterity) game",
     r"victory points?|set collection|score(?:s|d|ing)? points|trick[ -]taking|steal(?:ing)? cards|"
     r"collect(?:ing)? sets?|matching pairs?|social deduction|bidding|deduction cards?|"
     r"deck[ -]building|deck construction|roll[ -]and[ -]write|elimination game|"
     r"flip(?:ping)? (?:cards|coins|tiles)|shuffle (?:the|your) deck|worker[ -]placement|"
     r"word association|spelling game|spelling words|tug[ -]of[ -]war|play cards from|player takes turns|"
     r"points to win|questions correctly|win the race|checkmate|bluffing|dexterity game|"
     r"aim of the game|end of the round|card drafting|take turns|pair of cards|"
     r"score the most|highest (?:score|points?)|beer pong|matches your card",
     "A closed card, board, dice or party game and a specified competitive or physical mechanic."),
    ("digital_computer_game",
     r"video[ -]?game|(?:digital|computer|PC|mobile|online|browser[ -]based) game|"
     r"(?:2D|3D|2.5D|puzzle|action) platformer|visual novel|"
     r"(?:arcade|first[ -]person|twin[ -]stick|vertical[ -]scrolling) shooter|"
     r"(?:2D|3D|arcade) brawler|(?:arcade|kart|rally) rac(?:ing|er)|MMO|MMORPG|"
     r"(?:Steam|Android|iOS|PC|Mac|Linux|Xbox|PlayStation) (?:game|version|release|port)",
     r"Android|iPhone|iOS|iPad|Steam|Linux|MacOS|Windows|GOG|"
     r"Google Play|App Store|video[ -]?game consoles?|browser|Unity(?:3D)?|OUYA|"
     r"Unreal Engine|DirectX|PlayStation|Xbox|Nintendo|Wii U|"
     r"sprites?|alpha (?:key|build)|Steam key|frame rates?|controller support",
     "A specified computer game genre and a corroborating platform, executable build or digital production detail."),
)

FORMATS = tuple(
    (rule_id, re.compile(r"\b(?:" + fmt + r")\b", re.I),
     re.compile(r"\b(?:" + detail + r")\b", re.I), basis)
    for rule_id, fmt, detail, basis in FORMATS
)


def review(row):
    decision = baseline(row)
    if decision.get("status") or row.get("reason"):
        return decision

    title_and_pitch = " ".join((row["title"], row["blurb"]))
    source_text = " ".join((row["blurb"], row["story"], *row["rewards"]))
    if len(source_text) < 150 or HOLD.search(" ".join((title_and_pitch, source_text))):
        return decision

    for rule_id, fmt, corroboration, basis in FORMATS:
        offer = fmt.search(title_and_pitch)
        if not offer:
            continue
        detail = next((match for match in corroboration.finditer(source_text)
                       if match.group().casefold() not in offer.group().casefold()), None)
        if detail:
            decision.pop("reason", None)
            return {**decision, "status": "excluded", "rule_id": "extra_" + rule_id, "basis": basis,
                    "evidence_terms": [offer.group(), detail.group()]}
    return decision
