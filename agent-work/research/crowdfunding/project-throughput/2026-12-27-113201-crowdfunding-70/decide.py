"""Credit source rows whose creator pitch explicitly names a non-tabletop deliverable."""
from collections import Counter
import json
from pathlib import Path
import re
import sys

source,out,holds=map(Path,sys.argv[1:4])

def rx(pattern):
    return re.compile(r"\b(?:"+pattern+r")\b",re.I)

conflicts=rx(r"cthulhu|pokemon|pokémon|5e|5th edition|fifth edition|3\.5e|pathfinder|osr|d20|DCC|jdr|dnd|d&d|rpg\w*|hex\w*|map\w*|terrain|table\s*top|board\s*games?|card\s*games?|dice|character sheets?|roll\s*20|foundry vtt|rulesets?|rulebooks?|miniatures?|scenarios?|sandbox|role.?play\w*|point.?crawl|dungeons?|gaming|games?|fantasy|world.?build\w*|players?|gamebook|interactive|immersive|companion book|escape room|bestiary|folklore|post.apocalyp\w*|sci.fi|lore|franchise|add.on|sequel|bundle|anthology|reprint|re.iss[u]?e|re.release|relaunch|retry|back on kickstarter|(?:part|chapter|volume|book|number|vol)\.?\s+(?:2|3|ii|iii)\b")
rules={
 "Film or stage production":r"short documentary|documentary (?:film|show|series|feature|project|exploring|about|on|following)|feature.length (?:film|documentary)|independent (?:film|movie)|short film|feature film|filmed documentary|student film|thesis film|animated short|theatrical production|dance performance|puppet (?:show|performance)|one.act play|theatre production|theater production|stage play|comedy (?:short|pilot|special)|television pilot|web.series (?:about|following)|film production|video documentary|cinematic short|performance of a play|adaptation for the stage|post.production (?:of|for) (?:a|our|my|the) (?:film|movie)",
 "Recorded or live music":r"debut (?:album|ep|record)|concept album|music album|studio album|new (?:album|single|record)|live (?:album|concert|recording)|music video|record release|vinyl (?:record|album|pressing)|recording (?:my|our|the|of the) (?:first |debut |next )?(?:album|ep|single|song|soundtrack|disco)|full.length (?:album|record)|record (?:my|our|a|an|the) (?:first |debut |next )?(?:album|e\.?p\.?|single|music|record)|concert (?:performance|series|tour)|jazz festival|rock festival|solo (?:album|recording)|orchestral recording|music documentary|remastering (?:of|the)|score a film|live jazz",
 "Publication with specified type":r"cookbook|recipe book|poetry (?:book|collection)|collection of poems|book of poems|memoir (?:about|of|exploring)|my memoir|my autobiography|autobiographical book|children.s (?:illustrated |picture |coloring )?book|picture book (?:about|illustrating|for)|picture storybook for children|photography book|book of photographs|photo book|coffee.table book|coloring book|colouring book|art history book|biography of|nonfiction book|graphic memoir|dental textbook|how.to (?:cook|book)|a novel (?:about|following|set in)|historical novel|romance novel|publish (?:my|our) (?:first )?(?:novel|memoir)|magazine (?:about|dedicated to|covering|for) (?:food|fashion|music|culture|film|cars|urban)",
 "Food enterprise or concrete food offer":r"food truck|coffee shop|tea shop|vegan bakery|food trailer|small bakery|cookie company|pizzeria|bottled kombucha|craft brewery|microbrewery|wine bar|local restaurant|ice cream (?:shop|truck|parlor|parlour)|pop.up restaurant|family restaurant|specialty coffee|hot sauce company|coffee roaster|craft beer|chocolate shop|artisan cheese|locally roasted coffee|gluten.free bakery|cooking (?:classes|workshop)|catering business|brewery equipment",
 "Everyday consumer object":r"waterproof (?:boots|jacket|shoes)|leather (?:wallet|bags?|belt|boots|jacket)|bamboo (?:toothbrush|keyboard|socks)|cotton (?:t.shirts?|shirts?|towels|sheets|socks)|screen.printed (?:shirts?|t.shirts?)|hand.made (?:jewellery|jewelry|candles|soap)|solar (?:lamp|charger|battery)|portable (?:phone charger|battery charger|speaker|phone stand)|wallets? made of|watch straps?|bike (?:lock|light|helmet)|bicycle (?:helmet|trailer|lights)|phone (?:charger|holder|mount|case)|smartphone (?:stand|mount|holders?)|racing (?:bicycle|helmet)|usb (?:charger|hub|cable)|laptop (?:stand|bag|charger)|tablet (?:holder|stand)|pet (?:collar|harness|carrier)|dog (?:leash|harness|collar)|cat (?:litter|carrier)|folding (?:bike|bicycle|chair)|children.s (?:footwear|clothing)|running (?:socks|shoes|vest)|compression socks|sandals|knitted (?:scarves|socks)|standing desk|fountain pen|baby blankets?|makeup (?:brushes|brush)|jewellery collection|jewelry collection|scented candles|scented soap|skin.care products?|bottle opener|kitchen knives|chef.s knife|kitchen knife|fishing (?:rod|lures|reel)|ski goggles|camera straps?|camera bag|reusable (?:coffee cup|mug|bottle|utensils)|recycled (?:plastic bag|clothes)|eco.friendly (?:apparel|clothes)|soap bars?|vinyl decals?",
 "Local institution, exhibition or service":r"community garden|community food bank|homeless shelter|dog rescue|animal shelter|animal sanctuary|water wells?|clean water project|photo exhibition|photography exhibition|art exhibition|solo exhibition|art gallery|public mural|community mural|ceramic sculptures?|school supplies|school library|scholarship fund|mobile health clinic|community farm|food pantry|homeless outreach|urban garden|pet adoption|cat caf[eé]|dog training|art studio (?:rental|space)|studio space for artists|neighbou?rhood clean.?up|school field trip|bicycle repair|pottery studio|tattoo studio|nursing placement|dance school",
}
# For text that might be referring to an existing product, require a creator intent cue.
intent=rx(r"i am|i.m|i want|we are|we.re|we want|help|support|fund\w*|start\w*|open\w*|creat\w*|mak\w*|first|our|my|this|produc\w*|releas\w*|new|publish\w*|print\w*|build\w*|manufactur\w*|design\w*|bring\w*|introduc\w*|offer\w*|pre.order\w*|now|made|launch\w*|debut|record\w*|tell\w*")
compiled=[(kind,rx(body)) for kind,body in rules.items()]
counts=Counter()
with source.open() as f,out.open("w") as accepted,holds.open("w") as held:
    for row in map(json.loads,f):
        t,p=row["title"],row["pitch"]
        matches=[(kind,hit) for kind,pat in compiled if (hit:=pat.search(p))]
        if not matches:
            continue
        if not intent.search(t+" "+p) or re.search(r"\b(?:works? in|working in|set in|friends?.{0,30}operate|confronted by)\b", p, re.I) or conflicts.search(t+" "+p+" "+row.get("profile_blurb","")):
            row.update(status="withheld",reason="Creator offer wording or regional relevance requires additional evidence.")
            print(json.dumps(row,ensure_ascii=False),file=held)
            continue
        kind,match=matches[0]
        row.update(status="excluded_explicit_non_target_offer",rule=kind,evidence_phrase=match.group())
        print(json.dumps(row,ensure_ascii=False),file=accepted)
        counts[kind]+=1
print(json.dumps(counts,ensure_ascii=False,indent=2))
