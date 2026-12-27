"""Use original campaign bodies and substantive pledge rewards to decide exact funded offers."""
import ast
import re
from review_historical_full_stories import fragments, INTENT, INCLUSION, MIXED
from review_genre_specific_deliverables import clean
from review_creator_specific_public_deliverables import rx

HELD=rx(r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|"
        r"table[ -]top|board[ -]?games?|card[ -]?games?|gamebooks?|"
        r"rpgs?|ttrpgs?|role[ -]?play\w*|dungeons? (?:&|and) dragons?|"
        r"campaign setting|adventure module|roleplay\w*|dice|miniatures?|"
        r"cartograph\w*|map[ -]?editor|map[ -]?mak\w*|map generator|"
        r"player handbook|printed maps?|regional maps?|area maps?|"
        r"interactive fiction|gamif\w*|choose your own|"
        r"playing cards|a separate game|print[ -](?:and[ -]|to[ -])play|"
        r"OSR|Pathfinder|LARP|fantasy tabletop|playtest\w*)\b")

RULES=(
("recorded_music_or_sound",
 rx(r"\b(?:album|songs|studio recording|music video|spoken word|"
    r"audio[ -]?recording|original music|vinyl pressing|soundtrack|"
    r"orchestra recording|sound production|CD release|original score|symphony)\b"),
 rx(r"\b(?:vinyl|CDs?|MP3|wav files?|digital album|downloadable album|"
    r"digital download of (?:our |my |the )?(?:album|songs)|"
    r"audio recordings?|copies of (?:the |our |my )?(?:new )?album|"
    r"printed liner notes|choice of single|studio recording session|"
    r"private concert|acoustic concert)\b")),
("tangible_narrative_or_documentary",
 rx(r"\b(?:short film|feature film|independent film|animated short|"
    r"documentary|cinema|short movie|web series|film shoot|"
    r"post[ -]production for|movie premiere|film festival|"
    r"television program|scripted comedy)\b"),
 rx(r"\b(?:DVDs?|blu[ -]?ray|"
    r"name in the credits|film credit\w*|opening night tickets?|"
    r"private screening|advance screening|screening ticket\w*|"
    r"movie posters?|tickets? to (?:the |our )?(?:premiere|screening|film)|"
    r"visit to the set|behind[ -]the[ -]scenes footage|"
    r"credit as an (?:executive |associate )?producer)\b")),
("physical_book_or_independent_periodical",
 rx(r"\b(?:print[ -]run|printed book|new (?:fiction|nonfiction|novel|issue)|"
    r"poetry (?:book|collection|anthology)|"
    r"photo[ -]?book|picture book|children[’']s book|anthology of short stories|"
    r"cookbook|comic book|graphic novel|printed magazine|"
    r"autobiography|memoir|edited (?:anthology|journal)|"
    r"writing and publishing|my book|our book|written by)\b"),
 rx(r"\b(?:paperbacks?|hardcovers?|hardbacks?|signed (?:and numbered |physical )?cop\w*|"
    r"printed cop\w*|print edition|printed edition|"
    r"e[ -]?books?|signed bookplate|signed print|digit[ai]l copy of (?:the |my |our )?(?:book|magazine|issue)|"
    r"a copy of (?:the |my |our )?(?:book|magazine|issue|novel|anthology)|"
    r"ISBN|signed manuscript)\b")),
("physical_food_or_meal_venue",
 rx(r"\b(?:food truck|restaurant|new kitchen|food cart|coffee shop|"
    r"pastr\w* shop|bakehouse|brewery|chocolatier|"
    r"bakery|catering (?:business|service)|food stall|formulations for a drink)\b"),
 rx(r"\b(?:tasting (?:session|dinner|event|menu)|"
    r"tickets? to (?:our |the )?(?:tasting|dinner|launch party)|"
    r"tray of (?:cakes|cookies|pastries)|"
    r"bottles? of (?:beer|mead|wine|coffee|juice|kombucha)|"
    r"a bag of (?:coffee|cookies|granola)|"
    r"menu vouchers?|(?:a |one |two )?free (?:meal|lunch|breakfast|dinner)|"
    r"dinner for \d+|dinner for two|your name on the truck|"
    r"coffee tasting|wine tasting|home baked cookies|pound of coffee)\b")),
("physical_art_or_craft_object",
 rx(r"\b(?:ceramic\w*|art show|public art|public mural|"
    r"wall installation|bronze sculpture|paintings?|fine art prints?|"
    r"watercolou?r portraits?|art exhibition|professional photography|"
    r"stained glass|fibre art|needlework|pottery|handmade jewelry)\b"),
 rx(r"\b(?:numbered art print|signed art prints?|signed original|"
    r"limited edition prints?|artist proofs?|screen[ -]prints?|fine art prints?|"
    r"hand[ -]made bowls?|small bronze statue|"
    r"framed paintings?|original paintings?|original watercolou?rs?|"
    r"signed posters?|original art on canvas|custom jewelry|pottery workshop)\b")),
("stage_performance",
 rx(r"\b(?:staged reading|theatre production|theater production|stage play|"
    r"new dance (?:show|performance)|new musical|performance art festival|"
    r"contemporary dance|live[ -]stage show|puppet theatre|"
    r"rehearsal space|our production|our performance)\b"),
 rx(r"\b(?:admission|reserve(?:d)? seating|reserved seats?|playbill|"
    r"program credit|programme credit|backstage passes?|"
    r"tickets? to (?:our |the )?(?:show|premiere|play|performance)|"
    r"invitation to (?:our |the )?(?:dress rehearsal|casting|opening night)|"
    r"complimentary tickets?|front[ -]row seat|dress rehearsal)\b")),
)


def pledge_text(raw):
    try:
        tiers=ast.literal_eval(raw)
    except (ValueError,SyntaxError,TypeError):
        return ""
    if not isinstance(tiers,list):
        return ""
    return "\n".join(clean(x[1]) for x in tiers if isinstance(x,list) and len(x)>1
                    and isinstance(x[1],str) and len(x[1])>=14)


def review(title, blurb, story, rewards, category):
    reward=pledge_text(rewards)
    if len(reward)<45 or len(story)<125:
        return None,None
    complete="\n".join([title,blurb,story,reward])
    if HELD.search(complete) or INCLUSION.search(complete) or MIXED.search(complete):
        return None,None
    if category=="Games" or len(story.split())<30:
        return None,None
    narrative=fragments(story)
    evidence=[]
    for rule,objects,pledges in RULES:
        if not (pledge:=pledges.search(reward)):
            continue
        direct=objects.search(blurb) or objects.search(title)
        offer=next((m for line in narrative if INTENT.search(line) and (m:=objects.search(line))),None)
        if offer is None and direct and INTENT.search(story):
            offer=objects.search(story)
        if offer:
            evidence.append((rule,offer.group(),pledge.group()))
    if len(evidence)!=1:
        return None,None
    rule,item,pledge=evidence[0]
    return "E:creator_story_pledge_"+rule,{"funded_item":item,"specific_pledge":pledge}
