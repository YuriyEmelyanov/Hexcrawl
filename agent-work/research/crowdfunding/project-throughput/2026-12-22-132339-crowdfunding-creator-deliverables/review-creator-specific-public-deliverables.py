"""Resolve specific funded creator offers in original Kickstarter short descriptions."""
from review_genre_specific_deliverables import clean
from review_csv import MIXED_BUNDLE
from review_direct_software_execution import rx

HELD = rx(r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|"
          r"role[ -]?play\w*|rpgs?|ttrpgs?|dice|playing cards|card deck|tarot|"
          r"campaign setting|D&D|Dungeons & Dragons|OSR|Pathfinder|"
          r"game|games|gaming|gamif\w*|gamebook|interactive|table[ -]top|"
          r"battlemaps?|tilesets?|maps?|mapping|world[ -]?building|miniatures?|"
          r"delve|escape room|cosplay|haunted attraction|haunted house|"
          r"choose your own|on the grid|make your own adventure|fictional worlds?)\b")
# Evidence pairs identify the creative or practical object and its distinguishing use.
RULES=(
("recorded_audio",("music/","publishing/","journalism/","film & video/","art/"),
 rx(r"\b(?:first studio record|studio record|\d+[ -](?:track|song) album|"
    r"full[ -]length album|\d+[ -]track EP|spoken[ -]word album|podcast|radio station|"
    r"audio[ -]?book|radio docu\w*|vinyl pressing|a[ -]side single|"
    r"musical recordings?|studio sessions?|original score|vinyl record)\b"),
 rx(r"\b(?:host(?:ed|ing)?|talk(?:ing)? about|interview\w*|episodes?|radio|"
    r"broadcast\w*|listeners?|stream\w*|music\w*|vocal\w*|record(?:ing|ed)|"
    r"tracks?|songs?|studio|band|spoken word|"
    r"discussions?|DJ|live FM|a weekly show|narrat\w*|"
    r"explor(?:e|es|ing) the history of|podcast about|partner stations?|audio feed|"
    r"audio edit\w*|orchestra|sound engineer)\b")),
("practical_consumer_kit",("design/","technology/","fashion/","crafts/"),
 rx(r"\b(?:dashcams?|dash cameras?|infant teether|teething beads?|"
    r"smart irrigation system|automated irrigation|sprinkler controllers?|"
    r"weather stations?|measuring cups?|phone tripods?|"
    r"music stands?|dance shoes?|hearing aid accessories?|"
    r"guitar stands?|guitar pedals?|bass strings?|transport cases?|"
    r"bicycle training machines?|car chargers?|solar phone charger|"
    r"LED lighting|camping lanterns?|battery packs?|USB memory|"
    r"LED bike lights?|headphone cables?|foldable hangers?|"
    r"belt buckles?|underwear|toddler bibs?|water bottles? with|"
    r"breastfeeding (?:tops?|bras?|covers?)|ergonomic office chairs?|"
    r"phone holsters?|bike handlebars?|mounting brackets?)\b"),
 rx(r"\b(?:mount\w*|water itsel[ff]|wireless|valves?|solar|"
    r"capture images|power(ed)?|repair\w*|waterproof|support (?:and|&amp;) comfort|"
    r"silicone|sizing|thin and light|washable|toddler[s]?|"
    r"carry|breathable|wool|cotton|chafing|night time|camping|"
    r"built[ -]in|unfold\w*|carry[ -]on|replaceable|fabrics?|"
    r"practical|machined|recharg\w*|milliamp\w*|lumens?|noise reduc\w*|"
    r"baby (?:teeth|safety)|made (?:out )?of|ventilation|weatherproof|"
    r"shockproof|durable|calibrate\w*|insulated)\b")),
("venue_or_meal_service",("food/","design/","crafts/","art/"),
 rx(r"\b(?:food (?:truck|trailer|stand)|kitchen (?:trailer|renovation)|"
    r"juice shop|juice bar|sandwich shop|bakery|pastry shop|"
    r"crepe stand|noodle shop|soup kitchen|farm[ -]to[ -]table restaurant|"
    r"barbecue stand|coffee bar|espresso bar|tea shop|farmers[’']? market|"
    r"full[ -]service restaurant|pizzeria|cake shop|fish market|vegan cafe)\b"),
 rx(r"\b(?:customers?|serve|serves|serving|patrons?|"
    r"daily specials|lunch|dinner|takeaway|take[ -]out|breakfast|"
    r"serv(?:ice|ing)|selling|counter|cook\w*|bake\w*|"
    r"delivery|open(?:ing)? (?:our|my|a|the|next)|"
    r"growers?|lease|renovat\w*|equip\w*|license|"
    r"catering|sourcing|fresh produce|quality ingredients|"
    r"restaurant|prepared foods?|high quality food|safe foods?|hand[ -]made)\b")),
("fine_art_or_actual_exhibition",("art/","photography/","design/","crafts/"),
 rx(r"\b(?:public sculpture|bronze statue|oil paintings?|silkscreen posters?|"
    r"screen[ -]printed posters?|lithographs?|copper etchings?|"
    r"art prints?|watercolor portraits?|enamel jewelry|"
    r"photographic exhibition|photography exhibition|portrait exhibition|"
    r"stained glass window|community mural|painted mural|ceramic wall art|"
    r"fine art photography|an art gallery|gallery exhibition)\b"),
 rx(r"\b(?:paint(?:s|ed|ing|er)?|painter|artists?|artists' residenc\w*|"
    r"wall|street|gallery|canvas|artist studios?|etching|portraits?|"
    r"frame\w*|signed editions?|paper|exhibit\w*|"
    r"printmaking|silk[ -]screen|print(?:s|ed|ing)|"
    r"sculpt\w*|weld\w*|photograph\w*|bronze casting|casting in bronze|"
    r"pedestal|installation|municipal museum|curat\w*)\b")),
("specific_educational_service",("dance/","technology/","art/","theater/","journalism/","publishing/"),
 rx(r"\b(?:tutoring (?:site|service|platform)|"
    r"language lessons?|(?:drawing|painting|photography|piano|guitar|dance) classes|"
    r"vocational training|school science fair|educational curriculum|"
    r"classroom materials|adult literacy program|after[- ]school program|"
    r"children's choir|homework club|academic tutoring|"
    r"online education|book for tutors|reading program|music lessons)\b"),
 rx(r"\b(?:teachers?|kindergarteners?|school\w*|students?|"
    r"pupils?|reading (?:classes|skills)|mathematics|algebra|"
    r"music curriculum|practice|school holidays|libraries|lesson plans|"
    r"photosensitive|year[ -]olds?|after school|lectures?|"
    r"attend(?:ing|ance)|lessons in|apply(?:ing)? for a scholarship|"
    r"learn to (?:read|write|cook|draw|paint|sing)|literacy|"
    r"high school students|college students|classrooms?)\b")),
)

def review(title, pitch, category):
    title,pitch=clean(title),clean(pitch)
    combined=f"{title} {pitch}"
    if len(pitch)<31 or HELD.search(combined) or MIXED_BUNDLE.search(combined):
        return None,None
    for name,prefix,product,feature in RULES:
        if category and category.startswith(prefix):
            p,s=product.search(pitch) or product.search(title),feature.search(pitch)
            if p and s and s.group().lower() not in p.group().lower():
                return f"E:creator_explicit_{name}",f"{p.group()} | {s.group()}"
    return None,None
