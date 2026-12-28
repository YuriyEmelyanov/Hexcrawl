"""Finite original media and public event goals with affirmative and independent author witnesses."""
import json
from pathlib import Path
import re
import sys

import direct_offer_clauses as scan
from bounded_outputs import RPG, identify as bounded
from scope_products import clean, words

RISK = words(r"game[ -]?play|player characters?|campaign setting|"
             r"campaign guide|story game|game systems?|fan games?|video games?|"
             r"interacti\w*|choose.your.own|game master|game maps?|cartography|"
             r"edition of (?:d&d|dnd)|"
             r"(?:sandbox|worldbuilding|world building|game night)|"
             r"second campaign|relaunched|team behind the game|"
             r"for your campaign|for the game|new printing of|the return of")
PUBLISH = words(r"fund\w*|help\w*|mak\w*|print\w*|releas\w*|publish\w*|"
                r"kickstart\w*|financ\w*|design\w*|creat\w*|bring\w*|"
                r"illustrat\w*|produc\w*|writ\w*|draw\w*|shoot\w*|"
                r"now in|premier\w*|support\w*|premi[eè]re|"
                r"by|our|my|made|starring")
NUM = r"(?:\d{1,4}|one|two|three|four|five|six)"
PRINT_SPEC = [words(pattern) for pattern in (
    r"(?:full.colou?r|black.and.white|black & white|"
    r"hand.colou?red|artist.s edition|signed copies|"
    r"glossy|letterpress|deluxe hardcover|limited edition|"
    r"paperback|hardcover|hardback|trade paperback|softcover)",
    rf"{NUM} (?:volumes?|pages?|issues?|chapters?|strips?)|"
    rf"(?:issues?|volumes?|season|number) ?#? ?{NUM}|"
    r"anniversary edition|vertical scroll"
)]
TEXT_CUES = words(r"superhero|supernatural|manga|webcomic|"
                  r"book|pages|fiction|chapter[s]?|stories|prose|adventure story|"
                  r"comic|graphic novel|readers?|drawn|strip|writer|"
                  r"illustration[s]?|sequential|tale|authors?|screenplay|signed by")
FILM_CUES = words(r"shoot\w*|post.production|cinematograph\w*|"
                  r"short film|feature film|script|actors?|"
                  r"film crew|sound edit\w*|camera|sound design|"
                  r"editing|starring|documentary|"
                  r"festival release|series|trailer|"
                  r"on screen|film premiere|footage|score")
LOCAL_EVENTS = words(r"public concert|tour dates|live poetry|"
                     r"film festival|dance festival|stage festival|book fair|"
                     r"rehearsal space|free dance performance|"
                     r"screening series|multi.day festival|"
                     r"curated show|photo exhibition|arts residency")
EVENT_DETAIL = words(r"staged|venue|hosted|artists?|"
                     r"stalls?|screening\w*|staging|"
                     r"rehears\w*|\d+ days|outdoor stage|"
                     r"collaborat\w*|audienc\w*|tickets?|"
                     r"perform\w*|exhibitors?|curation|program\w*|"
                     r"film\w*|local makers|volunteers?|musicians?|"
                     r"installations?")
PITCH_MEDIA = words(r"comic books?|comic series|webcomics?|"
                    r"manga|a new novel|my next novel|novella|graphic novels?|"
                    r"poetry (?:book|anthology|collection)|trade paperback|"
                    r"graphic memoir|a visual memoir|comic anthology|"
                    r"poetry chapbook|"
                    r"c[oó]mic|bande dessin[eé]e|manga (?:tom[eoa]|volumen)|"
                    r"banda desenhada|revista literaria|volume de contos")
SCREEN = words(r"mini.series|web series|feature film|"
               r"short film|(?:length|minute) documentary|"
               r"short documentary|full.length documentary|"
               r"thriller short|"
               r"short movie|experimental film|"
               r"short narrative film|satirical short|film project|"
               r"fan film|mockumentary|a short video documentary")
EPISODE_FORM = words(rf"{NUM}[ -]minute|{NUM} minutes?|"
                     rf"{NUM} (?:parts?|episodes?)|part {NUM}|"
                     r"pilot episode|first episode|second episode|"
                     r"written and directed|directed by|"
                     r"screen adaptation|premier\w* in|"
                     r"feature.length|short documentary|"
                     r"casting\w*|an entire series|"
                     r"a film directed by|in post.production")


def independent(pattern, field, object_):
    return next((m.group() for m in pattern.finditer(field) if m.group() not in object_), None)


def identify(row):
    title, pitch, category = (clean(row.get(key)) for key in ("title", "pitch", "category"))
    profile = clean(row.get("profile_blurb"))
    alternates = json.dumps(row.get("alternate_offer_texts") or [], ensure_ascii=False)
    text = " ".join((title, pitch, profile, alternates))
    if RPG.search(text) or RISK.search(text):
        return False
    if len(pitch.split()) < 7:
        return None
    if row.get("variant_original"):
        result = bounded(row)
        if result is not None:
            return result
    explicit = PITCH_MEDIA.search(title) or PITCH_MEDIA.search(pitch)
    if explicit and words(r"publishing|comics|art|journalism").search(category):
        witness = next((value for pattern in PRINT_SPEC
                        if (value:=independent(pattern, pitch + " " + title, explicit.group()))),None)
        cue = independent(TEXT_CUES, pitch, explicit.group())
        if witness and cue:
            return ("numbered_linear_publishing",cue,explicit.group(),witness)
    screen = SCREEN.search(title) or SCREEN.search(pitch)
    if screen and words(r"film|documentary|animation|journalism|theater|art").search(category):
        witness = independent(EPISODE_FORM,title + " " + pitch,screen.group())
        cue = independent(FILM_CUES,pitch,screen.group())
        if witness and cue:
            return ("finite_screen_production",cue,screen.group(),witness)
    event = LOCAL_EVENTS.search(title)
    if event and words(r"film|art|photography|perform|dance|"
                        r"theater|design|music|publishing").search(category):
        witnesses = {m.group() for m in EVENT_DETAIL.finditer(pitch) if m.group() not in event.group()}
        if len(witnesses) >= 2 and PUBLISH.search(pitch):
            return ("stated_public_programme","production and delivery in author offer",event.group(),", ".join(sorted(witnesses)))
    return None

if __name__=="__main__":
    scan.identify=identify
    scan.main(*map(Path,sys.argv[1:]))
