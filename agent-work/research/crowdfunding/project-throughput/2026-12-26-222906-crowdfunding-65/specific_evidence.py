"""Find creator pitches that identify a non-tabletop deliverable and its purpose."""
import gzip
import json
from pathlib import Path
import re
import sys
from collections import Counter
from offers import HOLD

def patterns(body):
    return re.compile(r"(?<!\w)(?:"+body+r")(?!\w)",re.I)

SPECS = [
    ("screen-media", patterns(r"short film|feature film|feature.length|student film|documentary|cinematograph\w*|web.series|series pilot|webisodes?|video tutorials?|short movie|yt channel"),
     patterns(r"director|cameras?|filmmak\w*|screenplay|filming|episodes?|cast and crew|credits|screening|theater|actors?|cinema|motion pictures?|film school|special effects|post.production|specific film festival|studio shoot|YouTube|viewers|vlogs?|videographers?|video"),
     patterns(r"Film & Video|Journalism|Photography|Art|Technology|Publishing")),
    ("nonfiction-format", patterns(r"nonfiction|memoir\w*|autobiograph\w*|biograph\w*|cookbook\w*|recipe book|diet book|orthography|photobook|photography book|poetry book|poetry anthology|collection of poems|book of poems|self.help book"),
     patterns(r"book\w*|volume|essays|poetry|poems|health|author|print\w*|edition|hardcover|hardback|paperback|photograph\w*|publis\w*|literary|written|readers?|life story|recipes|history|guidelines"),
     patterns(r"Publishing|Food|Photography|Art|Journalism")),
    ("identified-consumer-product", patterns(r"backpack\w*|luggage\w*|suitcase\w*|water bottles?|fountain pens?|wrist\W?watch\w*|sunglasses|eyeglasses|computer keyboards?|mousepads?|phone cases?|camera lens|cameras?|camera bag|cables?|alarm clock|charging dock|earbuds|headphones|bluetooth speakers?|portable speakers?|screwdriver|drill bits?|ashtray|bicycle|skateboard|snowboard|shoe insoles?|cutting boards?|razor blades?|walking stick|paint brushes|clothing line|dresses|sweaters|necklaces?|earrings?|t.shirts?|flip.flops|dog leashes?|pet food|dog collars?|cat litter|glasses cases?|shoe laces?|water filters?|solar panels?|tripods?|edible|cosmetics|skin care|lipsticks?|hand soap|beard oil|cleaning products|craft beer|chocolates?|wine|salsa|protein bars?|kombucha|coffee blends?"),
     patterns(r"cotton|leather|durab\w*|cloth\w*|wash\w*|wear\w*|ergonomic|handmade|manufactur\w*|components?|design\w*|ingredients|batter\w*|chargin\w*|portable|production|materials?|designed|recycl\w*|model\w*|compact|lightweight|fits|pockets?|colors?|quality|quality control|made|product\w*|patent\w*"),
     patterns(r"Design|Technology|Crafts|Fashion|Food|Art")),
    ("real-premises-or-community", patterns(r"restaurant|coffee shop|tea shop|food truck|bakery|brewery|ice cream shop|art gallery|pet shelter|animal sanctuary|veterinary clinic|community garden|dance school|tutoring center|hair salon|tattoo studio|salon|community center|food pantry|food bank|shooting studio|homeless shelter|preschool|nursing home|medical center|pottery studio|classroom supplies|school supplies|medical equipment"),
     patterns(r"real estate|street|location\w*|renovate|renovation|equipment|community|permits?|neighbou?rhood|rent|local|town|city|repairs?|£|support|open\w*|students?|parents?|children|patients?|kitchen|council|licensed|on main|health"),
     patterns(r"Food|Theater|Technology|Crafts|Design|Art|Journalism|Publishing|Dance|Photography")),
    ("everyday-software", patterns(r"smartphone apps?|iphone apps?|android apps?|ios apps?|mobile apps?|website|online marketplace|mobile application|web.app|desktop apps?|software|smartphone platform|online service"),
     patterns(r"book appointments|medical records|real estate|parking spots|parking spaces|restaurants near|pet owners|dog owners|bookkeeping|doctors?|job seekers|find a job|volunteering|housing|event tickets|dating app|restaurant bookings?|tracking health|track calories|fitness|exercise routine|stocks|cryptocurrency|yoga classes|insurance|gardening|dress sizes?|fashion shoppers|photography|screen sharing|e.commerce|brain health|money transfer|commut\w*|search engine|homeowners|pay rent|personal finance|schoolwork|accessibility|mental health|caregivers"),
     patterns(r"Technology|Food|Fashion|Design|Photography|Journalism|Art|Publishing")),
    ("event-and-stage", patterns(r"dance festival|dance show|dance film|dance competition|dance recital|arts festival|film festival|art exhibition|solo exhibition|gallery exhibition|photography exhibition|dance (?:piece|performance)|theat(?:er|re) production|theatrical production|public mural|community mural|art installation|opera production|stand.up comedy|stage play|stage production|fringe festival"),
     patterns(r"gallery|venue|artist\w*|arts|classical|choreograph\w*|photograph\w*|audienc\w*|director\w*|perform\w*|danc\w*|theatre|theater|visual|music|musical|festival|actors|stage|show"),
     patterns(r"Art|Dance|Theater|Film & Video|Photography|Music|Crafts|Journalism")),
]

def match(row):
    title,pitch,tag=(row[k] for k in ("title","pitch","category"))
    full=title+" "+pitch
    if not title or not pitch or HOLD.search(full):
        return None
    if re.search(r"\b(?:inspired (?:by|from)|themed|for fans of|adapted (?:from|for)|collectible|multimedia|transmedia|interactive|merchandise|mixed media|various rewards)\b",full,re.I):
        return None
    for code,offer,subject,category in SPECS:
        if not category.fullmatch(tag.strip()):
            continue
        lead=offer.search(pitch)
        if lead:
            cross=subject.search(title+" "+pitch[:lead.start()]+" "+pitch[lead.end():])
            if cross:
                return code,lead.group(),cross.group()
    return None

def main():
    archive,out=map(Path,sys.argv[1:])
    counts=Counter()
    with gzip.open(archive,"rt") as source,out.open("w") as target:
        for line in source:
            row=json.loads(line)
            matched=match(row)
            if matched:
                code,locator,context=matched
                row.update(status="excluded_explicit_non_target_offer",rule=code,
                           offer_locators={"pitch":locator,"independent_context":context})
                print(json.dumps(row,ensure_ascii=True),file=target)
                counts[code]+=1
    print(json.dumps(counts,indent=2))

if __name__=="__main__":
    main()
