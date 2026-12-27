"""Recognize original prose, audiovisual and audio projects even when their story mentions fantasy."""
import re
import review_join

CATEGORIES = frozenset({"publishing", "comics", "film & video", "art", "music", "theater", "journalism"})
HOLD = re.compile(
    r"\b(?:hex(?:[ -]?(?:crawl|map|grid|tile|based|agon))|point[ -]?crawl|regional[ -]maps?|"
    r"fantasy[ -]maps?|map[ -]?making|cartograph\w*|wilderness (?:travel|explor\w*)|"
    r"table[ -]?top|role[ -]?play\w*|TTRPG|RPG|DND|D\s*&\s*D|"
    r"dungeons and dragons|pathfinder|OSR|OSE|"
    r"board[ -]?games?|card[ -]?games?|interactive fiction|gamebooks?|game masters?|"
    r"role(?:ll)?enspiel|jeu[x]? de r[oô]le|juegos? de rol|"
    r"choose[ -]your[ -]own[ -]adventure|adventure module|campaign (?:setting|rules)|"
    r"rulebooks?|creator tools|illustrated (?:map|atlas)|accessory pack|"
    r"game[ -]?design|video[ -]?games?|computer games?|playtest\w*|"
    r"also includ\w*|also (?:make|offer|comes)|comes with|bundle\w*|"
    r"stretch goal\w*|along with|multi[ -]?media|games?|gaming|maps?|atlas)\b", re.I
)
RULES = (
    ("fantasy_prose", re.compile(
        r"\b(?:fantasy|science fiction|sci[ -]?fi|dystopian|romance|romantic|mystery|horror|"
        r"historical|young adult|adventure|post[ -]apocalyptic|middle[ -]grade|debut)\s+"
        r"(?:fiction\s+)?(?:novels?|novellas?|short stor(?:y|ies)|picture books?)\b|"
        r"\b(?:my|our)\s+(?:first|second|third|latest|debut)\s+(?:novel|novella|memoir)\b", re.I),
     re.compile(r"\b(?:writ\w*|author\w*|publish\w*|page\w*|"
                r"editor|edit\w*|print\w*|prose|paperback|hardcover|ebook|e-book|"
                r"book[ -]series|manuscript)\b", re.I)),
    ("serialized_reading", re.compile(
        r"\b(?:graphic novels?|comic books?|comic strips?|comic series|webcomics?|"
        r"short story (?:collection|anthology)|poetry (?:book|collection)|"
        r"printed anthology|illustrated (?:novel|memoir))\b", re.I),
     re.compile(r"\b(?:writ\w*|artwork|panel\w*|artist\w*|issue\w*|"
                r"signed|read\w*|collect\w*|pages?|edit\w*|publish\w*|"
                r"print\w*|paperback|hardcover)\b", re.I)),
    ("recorded_show", re.compile(
        r"\b(?:audio drama|radio drama|scripted podcast|narrative podcast|docu[ -]series|"
        r"animated short|animated series|web[ -]?series|documentary|"
        r"short film|feature film|independent film|television pilot)\b", re.I),
     re.compile(r"\b(?:record\w*|starring|episodes?|cast|director\w*|"
                r"actors?|film\w*|voiceover|animat\w*|broadcast\w*|"
                r"season|shoot\w*|post[ -]production|premiere|film festival)\b", re.I)),
)


def exclusion(title, pitch, category):
    if (category or "").split("/")[0] not in CATEGORIES or len(pitch) < 38:
        return None, "outside the supported source contexts or short pitch"
    if HOLD.search(title + " " + pitch):
        return None, "possible game or mapping component"
    for name, named, delivery in RULES:
        if (what := named.search(pitch)) and (detail := delivery.search(pitch)):
            if what.start() <= detail.start() < what.end():
                continue
            if abs(what.start() - detail.start()) <= 115:
                return "E:specified_" + name, f"{what.group()} | {detail.group()}"
    return None, "no author-stated format and independent production context"
