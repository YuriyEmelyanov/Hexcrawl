"""Credit source-disclosed production activities from unresolved Kickstarter launches."""
from collections import defaultdict
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

source, output, qa, *earlier = map(Path,sys.argv[1:])
used={r["native_id"] for p in earlier for r in map(json.loads,p.open())}

def compile_words(value):
    return re.compile(r"\b(?:"+value+r")\b",re.I)

protected=compile_words(
    r"games?|gaming|gamif\w+|role.?play\w*|table.?top|jdr|ttrpg\w*|rpg\w*|"
    r"5e|d20|dnd|d&d|dungeons?|hexcrawl\w*|hex\w*|point.?crawl|"
    r"shadowdark|mausritter|pathfinder|osr|game masters?|"
    r"overland|wilderness|regional explor\w*|maps?|cartograph\w*|"
    r"terrain|world[ -]?build\w*|sandbox|"
    r"rulebooks?|campaign setting|adventure module|"
    r"playing cards|card decks?|deck of cards|gamebook\w*|"
    r"interactive story|choose your own|player characters?|campaign guide|"
    r"scenarios? for|setting (?:guide|book|creation)|visual novel|"
    r"interactive experience|relaunch|cross.compatible|3d board|"
    r"player\s+driven|players?|tabletop supplies|kits? of terrain|"
    r"bonus\s+(?:card|dice|map|game|rpg)|mixed catalog(?:ue)?"
)
scope = [
    (
        "recorded music or soundtrack",
        r"album|EP|vinyl|recordings?|record|soundtrack|double disc|discography",
        r"record\w+|vocals?|studi[oa]|press\w*|vinyl|musicians?|"
        r"guitar|acoust\w*|master\w+|mixing|mixdown|songs?|band|"
        r"orchestra|piano|composed|soundtrack|songwrit\w*|jazz|music|"
        r"tracks?|cd release|musical|original compositions?|[0-9]+ (?:songs|tracks)",
        r"record\w*|produce|press\w*|release\w*|releas\w*|mixing|"
        r"finish|launch|fund\w*|help\s+(?:us|me)|new|debut|first|"
        r"full\Wlength|studio|second|third|final|upcoming|available|"
        r"recorded|original|bringing|publishing|edition|music\s*$",
        r"music|performance|radio|sound|mixed media|sculpture|film"
    ),
    (
        "film, audio broadcast, or recorded interviews",
        r"(?:short|feature|student|independent|indie|documentary|fiction|animated|narrative|"
        r"experimental|cinematic|horror|comedy|biographic) film|short documentary|documentary|"
        r"short movie|feature length|short animation|animated series|webseries|web series|"
        r"podcast|tv series|tv show|short comedy",
        r"camera|footage|cast|film\w*|edit\w+|screen\w+|"
        r"filmmak\w+|director|cinematograph\w+|animat\w*|"
        r"diversity in (?:film|cinema)|shoot\w*|produc\w*|"
        r"sound design|film crew|interview\w*|episodes?|"
        r"written and directed|actors?|sound production|"
        r"the film follows|documenting|video interviews?|"
        r"channel|screening|premiere|festival|cinema|documentary",
        r"creat\w*|develop\w*|produce\w*|produc\w*|fund\w*|"
        r"shoot\w*|film\w*|premiere|episode|help (?:us|me)|"
        r"complet\w*|edit\w*|finish\w*|raise|record\w*|bring\w*|"
        r"season|debut|independent|depicts|released|documentary about|follows",
        r"film|cinema|television|shorts|documentary|animation|"
        r"webseries|narrative|drama|comedy|journalism|podcast|media"
    ),
    (
        "fixed fiction, visual print, or instructional volume",
        r"book|printed edition|manga|comic(?:s|book| books)?|"
        r"novel\w*|fiction anthology|graphic memoir|poetry|"
        r"biography|literary journal|physical volume|picture book|"
        r"coloring book|colouring book|memoir|cookbook",
        r"pages?|hardcover|hardback|paperback|printed|"
        r"print edition|publishing|illustrat\w*|picture|written by|"
        r"photographic|artwork|follows the story|readers?|"
        r"for children|children aged|childrens?|writers?|authors?|"
        r"recipes?|poems?|poetry|literature|comic|stories about|"
        r"original stories|drawings?|biographical|biography",
        r"releas\w*|collected|fund\w*|help (?:us|me)|"
        r"read\w*|print\w*|produc\w*|publish\w*|"
        r"written|writ\w*|narrat\w*|draw\w*|color\w*|"
        r"hardcover|hardback|paperback|pages?|illustrat\w*|"
        r"chapters?|first|second|new|biograph\w*|e.book|"
        r"dedicated to|happens when|tells us|tells the story",
        r"publish|books?|journalis|literar|comics|fiction|poetry|photograph|"
        r"antholog|webcomic|manga|graphic novel"
    ),
    (
        "venue, food production, or local practical service",
        r"coffee shop|barbershop|barber shop|hair salon|beauty salon|"
        r"bakery|restaurant|caf[ée]|food truck|brewery|brewhouse|butcher shop|"
        r"bookstore|soup kitchen|urban garden|community garden|farm stand|"
        r"coffee roaster|local stores?|grocery store|"
        r"animal shelter|animal sanctuary|veterinary clinic|community clinic|"
        r"childcare center|daycare center|nursery school|child care center|"
        r"music school|bicycle repair|footwear store|retail shop|pottery studio|"
        r"bike shop|yoga studio|fitness studio|fitness gym|climbing gym|dance studio|"
        r"skatepark|rehearsal space|art gallery|photography studio|theater space",
        r"shop|store|clinic|space|facility|business|food|kitchen|"
        r"ingredients|neighbou?rhood|community|customers?|local|"
        r"renovat\w*|bik\w*|studio|artisan\w*|brewing|beer|"
        r"classes?|training|downtown|equipment|permanent|"
        r"lease|frontage|building|funds|permits?|pop up|"
        r"locat\w*|serving|roadside|operat\w*|licensed",
        r"open\w*|start\w*|build\w*|relocat\w*|renovat\w*|"
        r"furnish\w*|buy|purchas\w*|tak\w* over|refurbish\w*|"
        r"acquir\w*|operate|equip\w*|repair\w*|launch\w*|"
        r"fund\w*|support\w*|convert\w*|turn\w* into|"
        r"expand\w*|establish\w*|bring\w*|move\w* into",
        r"food|craft|design|photo|community|journalism|dance|"
        r"fashion|film|art|product design|publishing"
    ),
    (
        "theatre, dance, or live performance production",
        r"theatre|theater|dance performance|stage play|comedy show|"
        r"live music|music festival|concert|choir|dance festival|"
        r"recital|musical production|"
        r"musical theatre|musical theater|opera|dance company|"
        r"art exhibition|photo exhibition|art festival",
        r"dancers?|singers?|performance|cast|crew|"
        r"rehears\w*|venue|schedule|baller\w*|compos\w*|"
        r"stage|musicians?|troupe|production|actors?|"
        r"touring|tickets|audience|photography|located|"
        r"pianist|costumes?|choreograph\w*|perform\w*",
        r"stag\w*|present\w*|perform\w*|rehears\w*|mount\w*|"
        r"audition\w*|produc\w*|showcas\w*|record\w*|"
        r"premier\w*|releas\w*|launch\w*|fund\w*|"
        r"exhibit\w*|open\w*|event|scheduled|honor\w*|"
        r"host\w*|program|festival|concert|bring\w*",
        r"theater|theatre|dance|music|photography|art|performan|comedy"
    ),
]

patterns = [(kind, *map(compile_words, (object_, detail, action)), re.compile(category,re.I))
            for kind, object_, detail, action, category in scope]

def normalize(value):
    return " ".join(unicodedata.normalize("NFC", value or "").split())

def independent_offer(title,pitch,tags):
    for kind,object_,detail,action,category in patterns:
        match=object_.search(pitch) or object_.search(title)
        if not match:
            continue
        remaining = pitch[:match.start()]+" "+pitch[match.end():] if match.string is pitch else pitch
        witness=detail.search(remaining)
        operation=action.search(remaining)
        if not witness or not operation:
            continue
        if category.search(tags) is None and (not object_.search(pitch) or len(remaining.split())<7):
            continue
        if witness.span()==operation.span() and not category.search(tags):
            continue
        return kind,match.group(),witness.group(),operation.group()
    return None

groups=defaultdict(list)
with output.open("w") as out:
    for row in map(json.loads,source.open()):
        if row["native_id"] in used:
            continue
        title,pitch=normalize(row.get("title")),normalize(row.get("pitch"))
        if len(pitch.split())<6 or not row.get("canonical_url") or not row.get("launch_utc"):
            continue
        offers=" ".join((title,pitch,*map(normalize,row.get("alternate_offer_texts",()))))
        if protected.search(offers):
            continue
        category=(row.get("category") or "")+" "+(row.get("subcategory") or "")
        if verdict := independent_offer(title,pitch,category):
            rule,object_,detail,operation=verdict
            row.update(status="excluded_explicit_non_target_offer",rule=rule,writer_offer=object_,
                       offer_context=detail,funded_operation=operation)
            row.pop("alternate_offer_texts")
            print(json.dumps(row,ensure_ascii=False),file=out)
            groups[rule].append([row["native_id"],title,pitch,object_,detail,operation,category])
rng=random.Random(274)
qa.write_text(json.dumps({key:{"count":len(value),"sample":rng.sample(value,min(40,len(value)))}
                           for key,value in groups.items()},ensure_ascii=False,indent=2)+"\n")
