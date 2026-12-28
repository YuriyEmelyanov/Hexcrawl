"""Resolve a named creator production using an original funding clause and its outcome."""
from collections import Counter, defaultdict
from hashlib import file_digest
import gzip
import json
from pathlib import Path
import random
import re
import sys

from adjudicate_retained_creator_stories import norm, words, TABLE, MIXED, NATIVE_FIELDS
from reconcile import replay

RISK=words(r"hexcrawl\w*|hex\w*|\bmapmaker\b|regional maps?|world maps?|city maps?|"
           r"maps for|map making|map generation|cartograph\w*|terrain crafting|"
           r"worldbuilding|world building|role.?play\w*|dungeons?|narrative dice|choose your own|"
           r"board games?|card games?|cards for play|gamebook|playing cards?|tarot|"
           r"videogame|video game|desktop game|roleplaying game|why this game|my game|our game|"
           r"rules expansion|tabletop accessory|interactive game|minifigures|book of spells|"
           r"augmented reality|virtual reality|interactive film|interactive comic|playable fiction|"
           r"previous campaign|earlier campaign|relaunch|reprint|second edition|new edition|"
           r"juego de rol|jeu de role|jeu de societe|rollenspiel|jdr")

# Link the main concrete financed activity to the same medium in an
# original campaign goal clause. Confirm manufacture/distribution in a
# separate paragraph or in an exact reward, never a generic thank-you.
GOAL = words(r"help (?:fund|finance|complete|support|make|produce|launch)|"
             r"help (?:us|me|them) (?:to )?(?:fund|finish|make|bring|finance|create|complete|"
             r"produce|open|renovate|equip|build|print|publish|release|record|install|"
             r"pay|shoot|film|distribute|show|transport|restore|manufacture|realize|stock)|"
             r"(?:we|i) (?:am |are |will be )?raising (?:funds|money) (?:to|for)|"
             r"(?:we|i) (?:need|hope|want|plan) to (?:fund|finish|make|bring|finance|create|"
             r"complete|produce|open|renovate|equip|build|print|publish|release|record|"
             r"install|pay|shoot|film|distribute|show|produce|transport|restore|manufacture)|"
             r"funds? (?:from|raised|will go|will be used|help us|will cover|cover|to produce)|"
             r"kickstarter (?:allows|will |campaign is to|campaign will|project will)|"
             r"your (?:money|pledge|donation|contribution) (?:will|goes)|"
             r"our (?:goal|objective|dream) is (?:to|a)|project funds|"
             r"pour (?:financer|publier|imprimer|produire|realiser)|"
             r"recaudar fondos|para (?:financiar|publicar)|"
             r"finanz\w* (?:druck|film|aufnahm\w*|produk\w*)")
DELIVERY=words(r"receiv\w*|includes?|(?:we will|we'll) (?:send|ship|deliver)|"
                 r"(?:(?:our|your|the|one) (?:own|special|signed|limited|physical|digital|printed) )|"
                 r"(?:one|two|three|\d) (?:copies|copy|tickets?|downloads?)|"
                 r"your copy|autograph\w*|deliver\w*|shipment|\bshipping\b|"
                 r"eksemplar|exemplaires?|exemplar|ejemplares?|gedruckt|imprime")
PRIMARY = [
    ("original_performance",r"play|opera|dance performance|concert|tour|music festival|theatre event|theatre production|"
      r"ballet|theater|theatre|circus show|dance show|theatre festival|theatrical production|"
      r"comedy special|stand.up comedy|stage production|live show|fashion show|performance project",
      r"rehears\w*|lighting|scenery|venue rental|theat\w* rental|stage management|"
      r"choreograph\w*|artist fees|set builders?|tour dates|costumes|hiring a venue|rent a venue|"
      r"rent the stage|audience|performance hall|public showing",
      r"opening night tickets?|closing night tickets?|tickets? to (?:the|our) (?:show|performance|concert|opening)|"
      r"(?:one|two|three|\d+) tickets?|admission|performance tickets?|VIP tickets?|"
      r"ticket to one|invitation to our"),
    ("linear_screen",r"short film|independent film|new film|movie|feature film|documentary|"
      r"animated short|animated film|pilot episode|television series|feature doc|web series|"
      r"film production|music video|film series|video series|court.metrage|cortometraggio|kurzfilm|"
      r"documentary film|video documentary|webseries",
      r"costs for film|rent\w* (?:camera|equipment|studio)|filming costs|camera gear|"
      r"filming expenses|making the film|cinematograph\w*|production equipment|actors?|"
      r"costumes|cast and crew|camera operator|director of photography|film crew|"
      r"final cut|post.?production|special effects budget|gaffer|sets and props|film festivals?|"
      r"film screenings?|theatrical release|paid actors|shooting|finish filming|"
      r"sound design|film editing|color (?:correction|grading)|location fees",
      r"dvd|blu.?ray|film premiere|download of (?:the|our) (?:film|movie)|"
      r"digital (?:copy|download) of (?:the|our) (?:film|movie|documentary)|"
      r"viewing link|streaming link|private screening|film credit|poster and dvd"),
    ("published_work",r"book|comic|comic book|novel|graphic novel|poetry collection|"
      r"short story collection|collection of poems|book of poetry|children.s book|photo book|"
      r"novella|audiobook|photobook|biography|anthology|artbook|art book|memoir|poetry chapbook|"
      r"print edition|publishing project|magazine|zine|livre|bande dessinee|buch",
      r"page\w*|printing costs|print run|printed copies|copy editing|proofread\w*|page layout|"
      r"graphic design|book cover|paperback|hardcover|book binding|bindings?|printing press|"
      r"copy of the book|isbn|launch at the bookstore|illustrator|illustrat\w*|hardbacks?|"
      r"manuscript|literary|book launch|book distribution|pay (?:the |our )?(?:writer|editors?|artist)|"
      r"printing and shipping|cost of printing",
      r"paperbacks?|hardbacks?|hardcovers?|printed copy|physical copy|copy of (?:the|our|my) (?:book|novel|"
      r"magazine|comic)|physical book|printed book|ebook|e-book|digital edition|bookplate|signed book|"
      r"autographed book|printed issue|signed (?:volume|chapbook|edition)|exemplaire imprime"),
    ("music_recording",r"first album|new album|album|vinyl album|studio album|new ep|ep|studio recording|"
      r"recording|first record|new record|vinyl record|new single|recorded performance|"
      r"musical album|album de musique|premier album|disque vinyle|debutalbum",
      r"studio time|mastering|audio mix\w*|mixing and|sound engineer|record\w* songs?|"
      r"recorded songs|recording engineer|music studio|studio album|session musicians?|"
      r"album artwork|design the cover|press\w* (?:vinyl|records?)|"
      r"album release|studio sessions?|record physical copies|musician fees|engineer fees|"
      r"songwriting|microphones|instrument costs|recording costs",
      r"(?:a|one|the) cd|vinyl|digital download of (?:the|our|my) album|"
      r"physical album|digital album|mp3|record download|copy of (?:the|our|my) (?:cd|album)|"
      r"album download|version of the album|cd version|signed cd"),
    ("fine_art_exhibition",r"photographic exhibition|art exhibition|solo exhibition|art show|public exhibition|"
      r"photo exhibition|installation|gallery show|screenprint series|print series|photography project|"
      r"original art series|lithograph|series of paintings|photo collection",
      r"prints?|canvas|gallery|frame\w*|framing|mounted works?|photo paper|canvas stretcher|"
      r"pigments?|transport the works|paint\w*|illustrations?|photo prints|installation costs|art supplies|"
      r"exhibit space|rent the gallery|renting gallery space|hanging works",
      r"limited edition print|gicl\w*e print|signed print|artist proof|fine art print|photographic print|"
      r"framed print|signed photograph|catalogue|invitation to the opening|original art"),
    ("food_preparation_and_space",r"food truck|commercial kitchen|craft brewery|bakery|bakeshop|cafe|"
      r"coffee shop|community kitchen|restaurant|neighborhood restaurant|chocolate shop|"
      r"coffee roasting|catering business|brewery|microbrewery|vegan bakery",
      r"cooking equipment|kitchen equipment|exhaust hood|health inspection|food preparation|"
      r"market stall|rental unit|industrial mixer|truck purchase|lease the kitchen|"
      r"commercial oven|renovation|bake\w*|organic ingredients|brewing equipment|"
      r"licenses and permits|\bpermit\w*|food safety|gas line|refrigerator|stove|"
      r"food production|food ingredients|plumbing|oven",
      r"meal for (?:one|two|four)|dinner for (?:one|two|four)|"
      r"tasting menu|baking class|kitchen tour|dinner voucher|free dinner|food voucher|"
      r"pack of coffee|bag of coffee|chocolate bars?|tour of the brewery|tasting session"),
    ("physical_community_project",r"community garden|community center|community workshop|schoolhouse|"
       r"school library|school kitchen|bicycle library|makerspace|tool library|"
       r"workshop space|summer camp|bike repair shop|locally owned bookstore|community pantry",
       r"tools?|compost|school furniture|classroom supplies|safety equipment|"
       r"renovat\w*|machinery|equipment|plumbing|electrical|school supplies|"
       r"rental|lease|bookshelves|seedlings|planters|materials|working space|community room",
       r"garden plot|garden tour|plants and seeds|your own planter|printed cookbook|book voucher|"
       r"tote bag|signed book|show tickets|training session|workshop entry|class admission"),
]
RULES=[(k,words(a),words(b),words(c)) for k,a,b,c in PRIMARY]


def identify(row):
    title,pitch,story=[norm(row.get(k)) for k in ("title","blurb","story")]
    if len(story)<125:
        return None
    prospect=f"{title} {pitch} {story[:1300]}"
    origin=list(GOAL.finditer(story))
    if not origin:
        return None
    rewards=[norm(t) for t in row.get("rewards") or []]
    alternate=" ".join(norm(t) for k in ("alternate_blurbs","alternate_topic_texts","alternate_reward_texts") for t in row.get(k,[]))
    whole=" ".join((prospect,story,*rewards,alternate))
    if any(pattern.search(whole) for pattern in (RISK,TABLE,MIXED)):
        return None
    outcomes=[]
    for rule,subject,use,reward in RULES:
        main=subject.search(prospect)
        if not main:
            continue
        direct=next(((g,subject.search(story,g.start(),g.end()+150)) for g in origin if subject.search(story,g.start(),g.end()+150)),None)
        if not direct:
            continue
        g, item=direct
        activity=next((x for x in use.finditer(story) if x.end()<g.start() or x.start()>item.end()),None)
        tier=next((m for s in rewards if DELIVERY.search(s) and (m:=reward.search(s))),None)
        distinct_exact=(item.group()==main.group() or bool(set(item.group().split())&set(main.group().split())))
        if not distinct_exact or not activity:
            continue
        # Both artwork and highly general terms need an exact separate delivery.
        if not tier:
            continue
        outcomes.append(dict(rule="original_intended_production_"+rule,authorized_goal=g.group(),
                             original_scope=item.group(), accountable_work=activity.group(),
                             independent_reward=tier.group(), goal_excerpt=story[g.start():item.end()+45]))
    return outcomes[0] if len(outcomes)==1 else None


def main(repo, prev, corpus, output):
    _, reviewed = replay(repo, prev)
    with gzip.open(output/"legacy-credited-native.json.gz","rt") as s:
        historic={int(n) for n in json.load(s)}
    observed=0
    accepted=defaultdict(list)
    for row in map(json.loads,corpus.open()):
        native=int(row["native_id"])
        if native in historic or ("Kickstarter",native) in reviewed:
            continue
        observed+=1
        if proof:=identify(row):
            accepted[proof["rule"]].append({**{k:row.get(k) for k in NATIVE_FIELDS},**proof,"verdict":"excluded"})
    rng=random.Random(73)
    with (output/"original-creator-budget-decisions.ndjson").open("w") as out:
        for records in accepted.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=out)
    with corpus.open("rb") as stream:
        audit=dict(corpus_sha256=file_digest(stream,"sha256").hexdigest(),native_ids=observed,
                   accepted={k:len(v) for k,v in accepted.items()},
                   held_without_three_positive_witnesses=observed-sum(map(len,accepted.values())),
                   samples={k:rng.sample(v,min(15,len(v))) for k,v in accepted.items()})
    (output/"original-creator-budget-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k!="samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:]))
