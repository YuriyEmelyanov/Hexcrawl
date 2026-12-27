"""Screen intact archived Kickstarter creator stories with immutable native identity."""
import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
from functools import lru_cache
import io
import json
from pathlib import Path
import re
import zipfile
from zoneinfo import ZoneInfo

from review_join import normalize
from review_new_native_snapshots import load_registry
from review_professional_source_purposes import classify as action_classifier
from review_full_story_funded_offer import exclusion as full_funded_offer

REF = ("https://github.com/jtman8/kickstarter-campaign-analysis/blob/"
       "4a5b15fe6baad8a697237f11039f95a7eb584a54/kickstarter_updated_with_scraping.csv.zip")
TABLETOP = re.compile(
    r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|world[ -]build\w*|"
    r"cartograph\w*|battlemaps?|map[ -]?mak\w*|"
    r"rpgs?|ttrpgs?|role[ -]?play\w*|dungeons? (?:&|and) dragons?|d\s*&\s*d|pathfinder|"
    r"sandbox|old[ -]school renaissance|osr|roll20|foundry vtt|"
    r"game ?masters?|dungeon masters?|sourcebooks?|campaign setting|"
    r"paper and pencil|pencil and paper|pen[ -]and[ -]paper|"
    r"print[ -](?:and[ -]|to[ -])play|table[ -]top|"
    r"board[ -]?games?|card[ -]?games?|dice|miniatures?|card decks?|"
    r"virtual table[ -]top|gamebooks?|choose your own adventure|"
    r"interactive fiction|playing cards|map generator|role[ -]playing|"
    r"playing cards|escape room)\b",re.I)
INCLUSION = re.compile(
    r"\b(?:hex[ -]crawls?|hexcrawls?|hex[ -]based (?:sandbox|exploration|travel|map\w*)|"
    r"(?:regional|overland|wilderness|keyed|world|numbered) hex(?:agonal)?(?:es|s)?|"
    r"hex(?:agonal)? (?:tiles?|grid|maps?)|"
    r"(?:wilderness|overland) (?:exploration|travel|maps?|encounters?)|"
    r"west[ -]marches|point[ -]?crawl)\b",re.I)
INTENT = re.compile(
    r"\b(?:please help|help (?:fund|produce|me|us|publish|print|finish)|"
    r"project to|aim (?:is )?to|want to|we(?:'re| are) (?:raising|funding|making|creating|launching|publishing)|"
    r"I(?:'m| am) (?:raising|funding|making|creating|launching|publishing|writing)|"
    r"fund(?:ed|ing|raise)? (?:for|to|the|my|our)|"
    r"funds? (?:will|to|go|towards?)|your (?:pledges?|donations?|backing|support)|"
    r"our (?:first|new|latest|next|debut)|my (?:first|new|latest|next|debut)|"
    r"funding goal|the goal of (?:this|the|my|our)|"
    r"the project (?:is|will be)|support (?:us|this|my|our)|"
    r"we need|I need|goal is to|ready to|would like to|"
    r"proceeds|publish(?:ing|ed)?|manufac\w*|release\w*|"
    r"building|recording|shooting|printing|production of|"
    r"first print run|for this project|we are building)\b",re.I)
MIXED = re.compile(
    r"\b(?:bonus|also includes?|including a|along with|comes with|stretch goal|"
    r"bundle|bundle contains|reward includes?|develop(?:ing)?|creating|"
    r"provide|includes?|(?:will |to )?(?:fund|make|launch|produce|"
    r"publish|create|design|develop))\b[^.!?\n]{0,62}"
    r"\b(?:rpgs?|ttrpgs?|board[ -]?game|card[ -]?game|gamebook|"
    r"map generation|hex map|role[ -]?playing|adventure module|"
    r"terrain tiles?|map pack|print[ -]and[ -]play)\b",re.I)
GAME_INTENT = re.compile(
    r"\b(?:board[ -]?games?|card[ -]?games?|video games?|mobile games?|"
    r"computer games?|digital games?|gaming hardware|game console|"
    r"playing cards|party game|escape rooms?|"
    r"interactive books?|interactive fiction|"
    r"game set|supplement for|adventure module|game rules)\b",re.I)
CATEGORY_ALIASES = {
    "Narrative Film":"Film & Video", "Documentary":"Film & Video","Shorts":"Film & Video",
    "Webseries":"Film & Video","Drama":"Film & Video","Comedy":"Film & Video",
    "Television":"Film & Video","Animation":"Film & Video","Film & Video":"Film & Video",
    "Experimental":"Film & Video","Thrillers":"Film & Video","Horror":"Film & Video",
    "Movie Theaters":"Film & Video","Romance":"Film & Video","Fantasy":"Film & Video",
    "Science Fiction":"Film & Video","Action":"Film & Video","Family":"Film & Video",
    "Festivals":"Film & Video","Music Videos":"Film & Video",
    "Fiction":"Publishing","Nonfiction":"Publishing","Academic":"Publishing",
    "Poetry":"Publishing","Children's Books":"Publishing","Periodicals":"Publishing",
    "Young Adult":"Publishing","Anthologies":"Publishing","Radio & Podcasts":"Publishing",
    "Translations":"Publishing","Letterpress":"Publishing","Literary Journals":"Publishing",
    "Literary Spaces":"Publishing","Art Books":"Publishing","Calendars":"Publishing",
    "Zines":"Publishing","Publishing":"Publishing","Comic Books":"Comics",
    "Graphic Novels":"Comics","Webcomics":"Comics","Comics":"Comics",
    "Illustration":"Art","Conceptual Art":"Art","Ceramics":"Art","Digital Art":"Art",
    "Art":"Art","Textiles":"Art","Public Art":"Art","Mixed Media":"Art","Painting":"Art",
    "Installations":"Art","Sculpture":"Art","Video Art":"Art","Performance Art":"Art",
    "Video":"Journalism","Journalism":"Journalism","Audio":"Journalism",
    "Print":"Journalism","Photo":"Journalism","Web":"Technology",
    "Apps":"Technology","Software":"Technology","Hardware":"Technology","Gadgets":"Technology",
    "Makerspaces":"Technology","Technology":"Technology","Wearables":"Technology",
    "3D Printing":"Technology","DIY Electronics":"Technology","Fabrication Tools":"Technology",
    "Flight":"Technology","Sound":"Technology","Robots":"Technology","Space Exploration":"Technology",
    "Design":"Design","Product Design":"Design","Graphic Design":"Design",
    "Architecture":"Design","Typography":"Design","Civic Design":"Design","Interactive Design":"Design",
    "Crafts":"Crafts","DIY":"Crafts","Woodworking":"Crafts","Knitting":"Crafts","Crochet":"Crafts",
    "Pottery":"Crafts","Weaving":"Crafts","Quilts":"Crafts","Glass":"Crafts","Embroidery":"Crafts",
    "Photography":"Photography","Fine Art":"Photography","People":"Photography","Places":"Photography",
    "Nature":"Photography","Photobooks":"Photography","Animals":"Photography",
    "Music":"Music","Country & Folk":"Music","Indie Rock":"Music","Rock":"Music","Electronic Music":"Music",
    "Hip-Hop":"Music","Pop":"Music","Classical Music":"Music","Jazz":"Music","Blues":"Music",
    "Faith":"Music","Kids":"Music","Latin":"Music","Metal":"Music","Punk":"Music",
    "R&B":"Music","World Music":"Music","Chiptune":"Music",
    "Theater":"Theater","Plays":"Theater","Musical":"Theater","Spaces":"Theater",
    "Immersive":"Theater","Festivals":"Theater","Comedy":"Theater",
    "Dance":"Dance","Performances":"Dance","Residencies":"Dance","Workshops":"Dance",
    "Apparel":"Fashion","Accessories":"Fashion","Fashion":"Fashion","Ready-to-wear":"Fashion",
    "Couture":"Fashion","Footwear":"Fashion","Jewelry":"Fashion","Pet Fashion":"Fashion",
    "Childrenswear":"Fashion",
    "Restaurants":"Food","Food":"Food","Small Batch":"Food","Drinks":"Food",
    "Food Trucks":"Food","Bacon":"Food","Farmer's Markets":"Food","Community Gardens":"Food",
    "Farmer's Market":"Food","Cookbooks":"Food","Events":"Food","Farms":"Food",
    "Vegan":"Food","Spaces":"Food",
    "Video Games":"Games","Mobile Games":"Games","Tabletop Games":"Games","Live Games":"Games",
    "Gaming Hardware":"Games","Playing Cards":"Games","Puzzles":"Games","Games":"Games",
}

def rx(s):
    return re.compile(s,re.I)

RULES = (
 ("authored_book_or_comic",{"Publishing","Comics","Art","Technology","Journalism"},
  rx(r"\b(?:novels?|memoirs?|autobiograph\w*|biograph\w*|"
     r"comic books?|graphic novels?|manga volumes?|short stor(?:y|ies)|"
     r"poetry (?:book|collection)|storybooks?|"
     r"children[’']s (?:books?|stor(?:y|ies))|picture books?|"
     r"recipes? (?:book|collection)|cookbooks?|"
     r"coloring books?|colouring books?|"
     r"workbooks?|textbooks?|instructional books?|monographs?|"
     r"literary anthology|collection of (?:poems|essays|short stories)|"
     r"nonfiction books?|non-fiction books?)\b"),
  rx(r"\b(?:pages?|copy|copies|edition|illustrat\w*|paperback|hardback|hardcover|"
     r"ebook|written by|reading|readers?|read aloud|print\w*|printed|"
     r"author\w*|writing|publisher|publish\w*|"
     r"manuscript|bookstores?|bookshops?|chapters?|"
     r"story collection|book cover|foreword|ISBN)\b")),
 ("authored_periodical_or_audio",{"Music","Film & Video","Publishing","Theater","Art","Photography","Journalism"},
  rx(r"\b(?:podcasts?|radio (?:broadcast|show|series)|audiobooks?|"
     r"magazines?|literary journal|newsletter|"
     r"audio drama|audio series|recording sessions?|"
     r"concert films?|music videos?|studio albums?|music albums?|"
     r"album recording|albums?|CD release|original songs?|vinyl pressing)\b"),
  rx(r"\b(?:listen\w*|song\w*|vocals?|interviews?|guitar|studio|"
     r"record\w*|orchestra|"
     r"shows?|seasons?|episodes?|chapters?|printing|musicians?|"
     r"hours of programming|locally produced|CD|12[ -]inch|music\w*|"
     r"publishing costs?|subscribers?|print issues?|"
     r"microphones?|record label|vinyl copies|"
     r"download[s]?|listeners?|readers?)\b")),
 ("authored_stage_or_motion_picture",{"Film & Video","Theater","Dance","Music","Art","Journalism","Photography"},
  rx(r"\b(?:documentar\w*|short films?|independent films?|animated (?:shorts?|films?|series)|"
     r"motion pictures?|feature(?:[ -]length)? films?|"
     r"web series|TV shows?|film production|"
     r"theat(?:er|re) production|stage productions?|"
     r"stage plays?|dance productions?|dance performances?|"
     r"musical theater|musical theatre|musicals?)\b"),
  rx(r"\b(?:footage|cast|crew|actors?|actress\w*|rehears\w*|cinematograph\w*|"
     r"post[ -]production|filming|shooting|screen[ -]?plays?|post production|"
     r"screening|festival|director\w*|on stage|director|"
     r"sets? and costumes?|edit\w*|venue|tickets?|projector|"
     r"record\w*|camera|performers?|dancers?|music for|choreograph\w*|"
     r"filmmak\w*|production costs?|award[ -]winning|episodes?)\b")),
 ("authored_material_product",{"Fashion","Crafts","Art","Design","Technology","Food"},
  rx(r"\b(?:t[- ]shirts?|jackets?|caps?|sweaters?|denim jeans|necklaces?|bracelets?|"
     r"earrings?|socks?|scarves|wallets?|sunglasses|shampoo|cologne|"
     r"perfume|hand soaps?|lotions?|dress(?:es)?|sandals?|sneakers?|"
     r"backpacks?|laptop cases?|watch straps?|lighters?|"
     r"coats?|candles?|tea blend|coffee beans?|fish sauce|"
     r"fermentation jars?|beers?|craft beers?|"
     r"cookies?|caramel|honey|chocolate bars?|"
     r"ceramic (?:plates?|bowls?|cups?)|pottery)\b"),
  rx(r"\b(?:cotton|leather|wool|silk|denim|scent\w*|knit\w*|"
     r"fashion|colour options|color options|zipper|sizing chart|"
     r"fits|wear\w*|polyester|recycled|ingredients?|"
     r"natural oils|ceramic\w*|titanium|flavo(?:u)?r\w*|"
     r"sizes?|braid\w*|jewelry|beads?|baked|gluten[ -]free|"
     r"brew\w*|coffee roasted|hand[ -]made|hand[ -]craft\w*|"
     r"made (?:by|in|from|of|with)|water[ -]?proof|"
     r"stitch\w*|manufactur\w*|screen[ -]print\w*|supply costs?)\b")),
 ("authored_photographic_or_fixed_art",{"Art","Photography","Design","Journalism","Publishing"},
  rx(r"\b(?:photo[ -]?books?|photography books?|photographic print\w*|"
     r"photo essays?|photographic series|photo portraits?|art prints?|"
     r"screen[ -]prints?|oil paintings?|fine art (?:prints?|exhibitions?)|"
     r"painted portraits?|murals?|sculptures?|art exhibitions?|"
     r"public art installations?|letterpress (?:print|poster)\w*)\b"),
  rx(r"\b(?:gallery|photograph\w*|paint\w*|artist\w*|"
     r"mounted|framed|portrait\w*|prints?|edition|artist proofs?|"
     r"camera|negatives?|photographer|handcrafted|sketch\w*|"
     r"visual art|print\w* costs?|installed|public space|"
     r"light display|photos?|canvas|etch\w*)\b")),
 ("authored_hardware_or_service",{"Technology","Food","Design","Journalism","Crafts"},
  rx(r"\b(?:food trucks?|coffee shops?|pizzerias?|bakeries|brewpubs?|"
     r"breweries|restauran\w*|catering business|organic farm|farmer\w* markets?|"
     r"water purifiers?|air purifiers?|drain plugs?|"
     r"solar panel(?:s| kit)?|battery charger\w*|motion sensors?|"
     r"earphones?|headphones?|speakers?|tripod\w*|"
     r"electric bicycles?|electric bikes?|mobile phone cases?|"
     r"microphones?|amplifiers?|guitar pedals?|audio interfaces?|"
     r"protective cases?|camera mounts?|bike racks?|toothbrushes?|"
     r"home automation|LED lamps?|soldering tools?|3D printers?|"
     r"robot kits?|weather stations?|melting furnaces?|scientific instruments?)\b"),
  rx(r"\b(?:kitchen|baking|bread|local food|customers?|"
     r"produce|bottles?|restaurant menu|delivery|farm fresh|"
     r"roast\w*|local business|lunch|dinner|"
     r"build\w*|construct\w*|location|"
     r"manufactur\w*|material\w*|housing|aluminum|aluminium|"
     r"device|pilot project|USB|battery|volts?|watts?|"
     r"sockets?|wiring|circuits?|bluetooth|wireless|electronic\w*|"
     r"power\w*|prototype|system|"
     r"sound|music|durable|fits|connect\w*)\b")),
)

@lru_cache(maxsize=470000)
def norm(x): return normalize(x)

def clean(text):
    return re.sub(r"\s+"," ",text or "").strip()

def fragments(text):
    return [s.strip() for s in re.split(r"\n+|(?<=[.!?])\s+",text) if len(s.strip()) >= 14]

def outcome(title, blurb, story, rewards, category):
    all_text="\n".join((title,blurb,story,rewards))
    if TABLETOP.search(title+" "+blurb) or MIXED.search(all_text):
        return None,None
    if INCLUSION.search(all_text) and TABLETOP.search(all_text):
        return None,None
    if category=="Games" or GAME_INTENT.search(title+" "+blurb):
        return None,None
    blurb=clean(blurb)
    if len(story.strip())<130 or not INTENT.search(story):
        return None,None
    context = fragments(story[:3500])
    reward=clean(rewards)[:6500]
    for label,groups,product,support in RULES:
        if category not in groups:
            continue
        named=product.search(blurb) or product.search(title)
        grounded=next(((s,match) for s in context if INTENT.search(s) and (match:=product.search(s))),None)
        if grounded is None:
            continue
        sentence, obj = grounded
        if corroboration:=support.search(reward[:3500]):
            if named or support.search(sentence):
                return "E:"+label, {"deliverable":obj.group(),"source":"story + specified pledge reward",
                                    "corroborating_term":corroboration.group()}
        if named and (agent:=support.search(story)):
            return "E:"+label,{"deliverable":obj.group(),"source":"story + description + production detail",
                               "corroborating_term":agent.group()}
    return None,None

def read_ids(path):
    raw=json.loads(path.read_text())
    return {int(i["native_id"] if isinstance(i,dict) else i) for i in raw}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--prior",type=Path,nargs="*",default=[])
    args=parser.parse_args()
    known,known_routes=load_registry(args.prior)
    source_tz = ZoneInfo("America/Chicago")
    url_slugs={x.rstrip("/").rsplit("/",1)[-1] for x in known_routes}
    with zipfile.ZipFile(args.archive) as z, z.open(z.namelist()[0]) as bf:
        stream=io.TextIOWrapper(bf,encoding="utf-8-sig",newline="")
        rdr=csv.DictReader(stream)
        counts=Counter()
        body={}
        conflicts=set()
        decision=[]
        priority=[]
        all_open=[]
        csv.field_size_limit(2*1024*1024)
        while True:
            physical_line = rdr.line_num + 1
            r=next(rdr,None)
            if r is None: break
            counts["physical_csv_records"]+=1
            try:
                native=int(r["id"])
                wall = datetime.fromisoformat(r["launched_at"])
                dt=wall.replace(tzinfo=source_tz).astimezone(timezone.utc)
            except (TypeError,ValueError):
                counts["no_valid_native_identity_or_timestamp"]+=1
                continue
            if wall.replace(tzinfo=source_tz,fold=0).utcoffset() != wall.replace(tzinfo=source_tz,fold=1).utcoffset():
                counts["ambiguous_local_launch_time_held"]+=1
                continue
            if dt.year not in range(2010,2027) or dt>=datetime(2026,12,4,tzinfo=timezone.utc):
                counts["out_of_window"]+=1
                continue
            if native in known:
                counts["known_native_id_rows"]+=1
                continue
            name=r["name"] or ""
            date=dt.isoformat().replace("+00:00","Z")
            if native in body:
                if body[native][1]!=date or norm(body[native][2]["name"])!=norm(name):
                    conflicts.add(native)
                else:
                    counts["identical_identity_duplicates"]+=1
                continue
            body[native]=(physical_line,date,r)
        legacy_routes = json.loads((Path(__file__).parent.parent/"dedup-source/x4.json").read_text())
        legacy_titles={(r.get("year"),norm(r.get("title") or "")) for r in legacy_routes.values()}
        for native,(line,date,raw) in body.items():
            name=raw["name"] or ""
            title=norm(name)
            year=int(date[:4])
            if native in conflicts or (year,title) in legacy_titles or title.replace(" ","-") in url_slugs:
                counts["identity_conflict_or_possible_legacy_alias"]+=1
                continue
            story,rewards,blurb=raw["story_text"] or "",raw["rewards"] or "",raw["blurb"] or ""
            category=raw["category"] or ""
            record=dict(platform="Kickstarter",native_id=native,title=name,launch_year=year,
                        launch_utc=date,source_url=REF,source_locator={
                            "member":"kickstarter_updated_with_scraping.csv","physical_line":line,
                            "identity":"id, name, launched_at", "evidence_fields":["blurb","story_text","rewards"]
                        },source_category=category,outcome_as_reported=raw["state"])
            if category.startswith("{"):
                try:
                    c=json.loads(category)
                    category=c.get("parent_name") or c.get("name") or ""
                except ValueError:
                    pass
            category=CATEGORY_ALIASES.get(category,category)
            counts["in_scope_exact_open_native_ids"]+=1
            readable = len(story.strip()) >= 130
            counts["original_author_story_readable" if readable else "original_author_story_too_short"] += 1
            dtxt="\n".join((name,blurb,story,rewards))
            if INCLUSION.search(dtxt) and (category in ("Games","Comics","Publishing","Technology") or TABLETOP.search(dtxt)):
                snippets=[clean(s)[:330] for s in fragments(story) if INCLUSION.search(s)][:16]
                priority.append({**record,"blurb":blurb,"signals":snippets})
                all_open.append([native,year,line,"protected_regional_or_mapping_signal"])
                continue
            status,basis=outcome(name,blurb,story,rewards,category)
            if status is None:
                status,basis=action_classifier(name,blurb,story,category)
            if status is None:
                status,basis=full_funded_offer(name,blurb,story,rewards,category)
            if status is None:
                reason="no_confirmed_offer_rule" if readable else "short_or_missing_story_and_no_decisive_blurb"
                all_open.append([native,year,line,reason])
                continue
            decision.append({**record,"status":status,"basis":basis})
        counts["verdicts"]=len(decision)
        counts["open"]=len(all_open)
        counts["geometry_priority"]=len(priority)
        result={"counts":counts,"by_status":Counter(i["status"] for i in decision),
                "reviewed":decision,"pending":all_open,"geometry_priority":priority}
        args.output.write_text(json.dumps(result,ensure_ascii=False))
        print(json.dumps({k:v for k,v in result.items() if k not in ("reviewed","pending","geometry_priority")},ensure_ascii=False))

if __name__=="__main__":
    main()
