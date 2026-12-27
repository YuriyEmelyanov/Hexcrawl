"""Screen creator text using offer and corroborating context within the same archive row."""

import gzip
import json
from pathlib import Path
import re
import sys
from collections import Counter

HOLD = re.compile(
    r"(?<!\w)(?:ttrpg|rpg\w*|dnd|d20|d&d|jdr|role.?play\w*|juego de rol|jeu de r[oô]le|rollenspiel|"
    r"table.?top|wargam\w*|hex\w*|map\w*|dice|decks?|cards?|dungeons?|donjons?|quests?|scenarios?|"
    r"fantas\w*|creatures?|monsters?|game\w*|gaming|jeux?|puzzles?|skirmish|terrain|print.and.play|"
    r"worldbuilding|sandbox|adventur\w*|miniatures?|figurines?|resin prints?|stls?|tokens?|"
    r"stretch goals?|add.ons?|zines?|rule\w*|bundle\w*|licensed|official adaptation|expansion|"
    r"relaunch\w*|retry|remake|reboot|second launch|second chance|previous project|refund\w*|"
    r"cance?lled|canceled|restart|remastered|second attempt|fund again|crowdfund again|sequel|reprint)(?!\w)", re.I
)

RULES = [
    ("audio-production", "Music",
     r"record (?:and (?:produce|release) )?(?:(?:my|our|an?|the) )?(?:(?:first|new|second|debut|next|upcoming|original|full.length) )?(?:album|ep|cd|record)|(?:album|ep|record) (?:of (?:original )?(?:songs|music|compositions)|to be released)|(?:make|create|produce|shoot|release|film) (?:a|my|our|the) (?:first |new |next |debut )?music video|studio (?:recording|time)|mixing and mastering|(?:recording|production) of (?:my|our|an?) (?:new |next |first |debut )?(?:album|ep|cd)|(?:album|music|vinyl|ep) (?:available|released) on (?:vinyl|cd|bandcamp)",
     r"music\w*|album|ep|cd|songs?|studio|vinyl|band|orchestra|piano|guitar|record\w*|master\w*"),
    ("screen-production", "Film & Video",
     r"(?:make|fund|finish|shoot|create|produce|complete|release) (?:a|my|our|the|this) (?:(?:first|next|new|upcoming|debut|independent|student) )?(?:film|movie|short|documentary|series|screenplay)|a (?:short|feature.length|student|independent) (?:documentary|film|movie) (?:about|by|written|based on|following|set in|to tell|featuring|telling)|(?:post.production|principal photography) (?:for|of)|a documentary (?:about|film about|following|series about)|(?:filmed|shot) (?:on location|in 4k)|(?:short|feature) film (?:production|by|about|crew|written by)",
     r"film\w*|short|movie|video|documentary|cinema|screen\w*|direct\w*|camera|produc\w*|cast|crew|shoot\w*|viewers"),
    ("print-and-paper", "Publishing|Comics|Art",
     r"(?:my|our|a|the|this) (?:first |next |new |latest )?(?:memoir|autobiography|cookbook|poetry collection|poetry book|poetry anthology|photo book|photobook|book of poems|book of poetry)|(?:collection|anthology) of (?:poems|personal essays|recipes)|(?:publish|print|self.publish) (?:my|our|an?|the) (?:first |next |new |latest |second )?(?:novel|book of poetry|book of poems|fiction novel|cookbook|memoir|autobiography)|(?:illustrated|rhyming) (?:children.s|picture) book about|a (?:picture|children.s) book (?:about|for) (?:toddlers|new parents|bereavement|cancer|diversity|babies|young readers|early readers|resilience|empathy|bullying|mental health|kids with)|(?:printed|published|available) (?:as|in|on) (?:paperback|hardcover|hardback)",
     r"book\w*|novel|copies|poet\w*|photo\w*|author|print\w*|writ\w*|memoir|story|read\w*|publish\w*|character\w*|illustrat\w*|fiction"),
    ("specific-premises", "Food|Crafts|Art|Technology|Design",
     r"(?:open|build|renovate|launch|fund|upgrade|buy|expand|start|outfit)(?:ing)? (?:up )?(?:a|an|our|my|the|this) (?:(?:first|new|own|small|local|mobile|independent|community|vegan) )?(?:bakery|caf[eé]|restaurant|kitchen|coffee shop|tea shop|food truck|taproom|brewery|brewpub|food pantry|food bank|farm shop|farmers market|print shop|art gallery|recording studio|pottery studio|commercial kitchen)|(?:restaurant|bakery|caf[eé]|brewery) (?:in downtown|on main street|at our new location|equipment and renovation)|(?:our|my|the) first brick.and.mortar (?:store|shop|restaurant|location|caf[eé]|bakery)",
     r"restaurant|bakery|caf[eé]|brew\w*|chef|business|stock|serv\w*|food|kitchen|town|community|city|studio|local|space|ingredient\w*|farm\w*|drink\w*|customer\w*"),
    ("material-deliverable", "Fashion|Design|Technology|Food|Crafts",
     r"(?:make|offer|produce|create|launch|develop|designed|bring you|manufacture|start|introducing)(?:ing)? (?:a|an|my|our|the|this)? ?(?:(?:limited.edition|handmade|reusable|new|first|better|organic|sustainable|eco.friendly) )?(?:clothing line|apparel brand|leather bag|tote bag|cotton t.shirt|baby clothing|dress shirt|sunglasses|wristwatch|eyeglasses|jewelry collection|skincare line|phone case|folding bike|electric bicycle|electric skateboard|coffee grinder|water bottle|fountain pen|bike helmet|camping stove|standing desk|computer keyboard|coffee maker|water filter|hot sauce|coffee blend|chocolate bar)(?:s)?",
     r"design\w*|made|make|wear\w*|brand|fabric\w*|market|manufactur\w*|material\w*|leather|durabl\w*|built|product\w*|qualit\w*|comfort\w*|food|ingredients|batter\w*|charging|portable|voltage"),
]
RULES = [(key,re.compile(category,re.I),re.compile(r"\b(?:"+offer+r")\b",re.I),
          re.compile(r"\b(?:"+context+r")\b",re.I))
         for key,category,offer,context in RULES]

def classify(row):
    title,pitch,category=(row[k] for k in ("title","pitch","category"))
    if not title or not pitch or HOLD.search(title+" "+pitch):
        return None
    for key,tag,offer,context in RULES:
        if not tag.fullmatch(category.strip()):
            continue
        lead=offer.search(pitch)
        if lead:
            supporting=context.search(title+" "+pitch[:lead.start()]+" "+pitch[lead.end():])
            if supporting:
                return key,lead.group(),supporting.group()
    return None

def main():
    archive,out=map(Path,sys.argv[1:])
    counts=Counter()
    with gzip.open(archive,"rt") as source,out.open("w") as target:
        for line in source:
            row=json.loads(line)
            match=classify(row)
            if match:
                key,locator,context=match
                row.update(status="excluded_explicit_non_target_offer",rule=key,
                           offer_locators={"pitch":locator,"independent_context":context})
                print(json.dumps(row,ensure_ascii=True),file=target)
                counts[key]+=1
    print(json.dumps(counts,indent=2))

if __name__=="__main__":
    main()
