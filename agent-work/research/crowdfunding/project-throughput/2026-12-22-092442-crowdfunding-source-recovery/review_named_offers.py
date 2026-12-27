"""Recognize explicit independent Kickstarter offers when a generic pitch was left unresolved."""
import re
import review_join
from review_concrete_categories import CORE
from review_csv import MIXED_BUNDLE


def p(text):
    return re.compile(text, re.I)


STOP = p(r"\b(?:dice|playing cards|miniatur\w*|table[ -]top|board[ -]?games?|card[ -]?games?|"
         r"games?|gaming|maps?|atlas|kickstarter rewards may include|interactive fiction|"
         r"looks like a game|playtest|virtual tabletop|hexes)\b")


RULES = (
    (
        "podcast_or_video_equipment",
        ("film & video/", "journalism/", "publishing/", "music/", "technology/"),
        p(r"\b(?:podcast(?:ing)?|video series|video channel|YouTube channel|YouTuber|"
          r"community radio|online radio station|short video series|"
          r"live[ -]?stream show|radio show|recording studio|video blog)\b"),
        p(r"\b(?:microphones?|camera\w*|new equipment|filming gear|studio equipment|"
          r"audio interface|editing (?:suite|software|equipment|costs)|episode\w*|"
          r"interviews?|production|upgrad\w*|host\w*|broadcast\w*|record(?:ing|ed)|"
          r"streaming|video production|release schedule|create content)\b"),
    ),
    (
        "education_or_live_workshop",
        ("art/", "dance/", "food/", "theater/", "publishing/", "technology/", "journalism/"),
        p(r"\b(?:workshops?|(?<!of )courses?|camp for (?:children|kids)|classes|after[ -]school program|"
          r"curriculum|teaching materials|classes for|school program|school trip|"
          r"student trip|summer camp|language lessons|arts program|tuition fees)\b"),
        p(r"\b(?:after school|students?|teacher\w*|educat\w*|teaching|mentor\w*|"
          r"kids|children|schools?|field trips?|skill building|craft work|music|"
          r"art (?:and design|and photography)|local community|academic|literacy|university)\b"),
    ),
    (
        "prose_or_photography_book",
        ("publishing/", "journalism/", "photography/", "art/", "comics/"),
        p(r"\b(?:book(?:s)?|photobook|magazine|periodical|volume|zine|publication|"
          r"novel(?:s)?|memoir|poem collection|anthology|recipe book)\b"),
        p(r"\b(?:\d{2,3}[ -]page(?:s)?|\d{2,3}\s+pages|illustrated by|"
          r"illustrated (?:personal history|biography|autobiography|memoirs?|family story)|"
          r"hard[ -]?(?:cover|back)|soft[ -]?cover|printed in color|"
          r"professional editor|publishing costs|print(?:ing)? the book|"
          r"printable (?:photo|recipe|poem)|publisher|ISBN|book tour|"
          r"black and white photo\w*|film photography|analog photography|"
          r"documentary photography|collection of portraits)\b"),
    ),
    (
        "original_service_operations",
        ("technology/", "design/", "journalism/", "food/"),
        p(r"\b(?:application|app|website|web service|mobile platform|online service|browser plugin|"
          r"Chrome extension|software|cloud service|platform as a service|database)\b"),
        p(r"\b(?:train schedules?|manage appointments?|public transit|water[ -]?quality|"
          r"crop (?:monitoring|planning)|"
          r"sport(?:s)? (?:stats|statistics|scores)|return on investment|tax return\w*|"
          r"rent(?:al)?(?:s)? (?:listings?|agreements?|housing)|"
          r"(?:easy|secure) payment\w*|match volunteers?|pet (?:owners?|sitting)|"
          r"report potholes?|pay (?:your|a) bill\w*|record attendance|"
          r"private tutors?|job search|hiring process|legal documents?|"
          r"manage files|filing taxes|shop online|school attendance|"
          r"social media (?:marketing|feeds)|parking lot\w*|"
          r"audio streaming|music (?:streams?|playlists?)|"
          r"third[ -]party hosting|host your own blog|order food|"
          r"health monitoring|check blood pressure|"
          r"household budgeting|bank transactions|report (?:dog|cat|pets?) missing|"
          r"ride[ -]?sharing|home repair|child care|barber shops?|postage labels?)\b"),
    ),
)


def exclusion(title, pitch, category):
    c = category or ""
    if len(pitch) < 27 or any(x.search(title + " " + pitch) for x in (CORE, MIXED_BUNDLE, STOP)):
        return None, "protected format or limited original text"
    for label, prefixes, product, production in RULES:
        if label == "education_or_live_workshop" and not re.search(
            r"\b(?:teach\w*|offer\w*|creat\w*|fund\w*|attend\w*|tuition|host\w*|"
            r"organis\w*|organiz\w*|enrol\w*|develop\w*|provid\w*|launch\w*|"
            r"rais\w*|scholarship\w*|cost\w*|send|travel)\b", pitch, re.I):
            continue
        if c.startswith(prefixes) and (what := product.search(pitch)) and (detail := production.search(pitch)):
            if abs(what.start() - detail.start()) <= 110 and not (what.start() < detail.end() and detail.start() < what.end()):
                return f"E:offer_{label}", f"{what.group()} | {detail.group()}"
    return None, "needs detailed author description"
