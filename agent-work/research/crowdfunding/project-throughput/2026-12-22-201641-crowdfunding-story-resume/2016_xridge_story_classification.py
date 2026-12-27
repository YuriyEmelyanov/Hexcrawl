"""Generate grounded scope decisions from independently archived creator copy."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

BLOCK = re.compile(
    r"\b(?:hex(?:es|crawl\w*|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|world[ -]build\w*|"
    r"cartograph\w*|battle[ -]?maps?|map[ -]?mak\w*|map editor|"
    r"rpgs?|ttrpgs?|role[ -]?play\w*|dungeons? (?:&|and) dragons?|d\s*&\s*d|pathfinder|"
    r"old[ -]school renaissance|roll20|foundry vtt|virtual table[ -]top|"
    r"game ?masters?|dungeon masters?|sourcebooks?|campaign setting|adventure module|"
    r"board[ -]?games?|card[ -]?games?|dice|miniatures?|card decks?|"
    r"table[ -]top|gamebooks?|choose your own adventure|interactive fiction|"
    r"pen[ -]and[ -]paper|print[ -](?:and[ -]|to[ -])play|"
    r"standalone game|a bonus game|physical game or|escape room|larp)\b", re.I
)
FINANCES = re.compile(
    r"\b(?:I|we)(?:['’](?:m|re|ve)| (?:are|am|will|have|hope|want|wish|need|plan|intend))\b|"
    r"\b(?:fund\w*|pledge\w*|backer\w*|producing|creating|launching|presents|production of|"
    r"pre[ -]?orders?|campaign|raise (?:money|funds)|support us|present(?:ed|ing) at|initial print run)\b",re.I
)
TYPES = [
    ("recorded_music", ("music",), "A named music recording or release supported by an explicit studio, track, recording or distribution detail.",
     r"\b(?:studio album|full[ -]length album|first album|new album|third album|second album|debut album|"
     r"album recording|record (?:our|my|a) (?:first |new |debut )?album|studio recording|"
     r"cover album|vinyl pressing|new record|first record|debut record|new EP|debut EP|recording an EP|"
     r"recording a (?:new single|song|EP)|record my songs)\b",
     r"\b(?:studio|producer|mastering|album art|tracks?|press\w*|session musicians?|vinyl|guitars?|"
     r"vocals|CDs?|release date|liner notes|digital album|streaming platforms)\b"),
    ("screen_film_production", ("film & video","film","video","art","journalism"), "An identified film or screen series, corroborated by specific production or screening information.",
     r"\b(?:short film|feature film|first documentary|documentary film|feature documentary|"
     r"documentary series|animated short|animated film|pilot episode|television pilot|documentary about|"
     r"film about|producing (?:a|our|my|the) (?:film|documentary)|"
     r"(?:independent|student) film|indie film|short documentary|documentary project)\b",
     r"\b(?:filmed|filming|cinematograph\w*|sound mix\w*|editing|camera|actors|festival|"
     r"post[ -]production|director|crew|scenes|screening|premiere|locations|production budget)\b"),
    ("static_print_edition", ("publishing","comics","art","photography","design","crafts"), "The creator specifies an existing or planned static reading or art edition and describes printing, writing or distribution.",
     r"\b(?:picture book|children[’']s book|illustrated book|poetry collection|graphic novel|comic books?|"
     r"comic book series|short story collection|collection of poems|book of poems|illustrated memoir|"
     r"cookbook|recipe book|photography book|photo book|photobook|coffee[ -]table book|"
     r"publish (?:my|our|the|a) (?:new |first |debut |second |illustrated )?(?:book|novel|memoir)|"
     r"print (?:my|our|a|the) (?:first |new )?(?:book|comic|novel)|"
     r"book of (?:photographs|essays|poetry)|limited edition art prints?)\b",
     r"\b(?:pages?|print run|printing|written|chapters?|hardcovers?|hardbacks?|paperbacks?|"
     r"illustrat\w*|paper|bound|edition|press proof|printed copies|shipping|artwork|bookmark|literary)\b"),
    ("live_performance", ("theater","dance","music","art"), "A specific live performance or festival, with a cast, staging, venue or admission arrangement.",
     r"\b(?:theatre production|theater production|stage production|live performance|new play|one-act play|"
     r"original musical|dance performance|puppet show|one[ -]woman show|one[ -]man show|"
     r"world premiere play|Fringe festival|theatre festival|theatrical production|"
     r"(?:produce|stage) (?:a|our|my|the) (?:new |original )?play|choir concert)\b",
     r"\b(?:cast|costumes|rehearsals?|tickets?|stage|opening night|audience|actors|lighting|dance company|"
     r"composers?|choreograph\w*|venue|theatre|theater|opening|tour)\b"),
    ("physical_household_use", ("design","technology","crafts","food","fashion"), "The specified item is consumer equipment and the story describes the physical use or manufacturing.",
     r"\b(?:phone case|iPhone case|phone stand|charging dock|tablet holder|phone charger|"
     r"bicycle lights?|bike light|bicycle trailer|phone mount|camera mount|bike rack|"
     r"bike pump|bicycle pump|wearable light|desk lamp|wallet|travel mug|"
     r"coffee grinder|water bottle|fountain pen|backpack|leather bag|tool roll|"
     r"rain jacket|camping stove|folding chair|leather belt|garden planter|aquarium controller|"
     r"noise.cancell\w+ headphones|wireless earbuds|portable speaker|bed sheet|roller skates|"
     r"electric longboard|electric skateboard|electric scooter|home thermostat|"
     r"shoe insoles?|wrist watch|sunglasses|wristwatch|dog leash|dog collar|running shoes|"
     r"ice cube tray|kitchen utensil|toothbrush|solar panel|phone grip|"
     r"leather jacket|power bank|bicycle helmet|electric bike|bike helmet|knife sharpener)\b",
     r"\b(?:fabric\w*|stainless|manufactur\w*|leather|steel|cotton|made of|fits?|product design|"
     r"fasten\w*|prototype|alumini?um|waterproof|made from|mount\w*|sensor|plastic|weights?|"
     r"lightweight|silicone|consumer hardware|waxed|handmade|durable|weatherproof|battery|"
     r"charge|handling|engineered|retail|guarantee)\b"),
    ("food_or_beverage_business", ("food","design","technology"), "A defined real food service or retail product supported by actual menu, sourcing, production or premises details.",
     r"\b(?:food truck|new restaurant|our restaurant|our bakery|small bakery|"
     r"make our coffee shop|open a coffee shop|roastery|coffee roaster|craft brewery|"
     r"brewery taproom|distillery|ice cream shop|small batch chocolate|artisan chocolat\w*|"
     r"new pizzeria|our pizzeria|new cafe|new café|opening a bakery|making chocolate)\b",
     r"\b(?:cooking|kitchen|menu|local farms?|serving|dining|produce|flavou?rs?|baking|breads?|"
     r"dough|ingredients|roasted|coffee beans?|tasting|cacao|growers?|industrial oven|Brew\w*|"
     r"grain|hops|gluten|beverages|cider|rolls?|sandwiches|ice cream)\b"),
]
TYPES=[(k,c,b,re.compile(product,re.I),re.compile(support,re.I)) for k,c,b,product,support in TYPES]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path);parser.add_argument("output",type=Path)
    args=parser.parse_args()
    base=json.loads(args.source.read_text())
    reasons=Counter()
    rules=Counter()
    decisions=[]
    residual=[]
    for row in base["rows"]:
        row=dict(row)
        story=row.pop("story")
        pitch=row.pop("published_description")
        topical=row.pop("thematic_hold")
        title=row["title"]
        family=row["source_category"].split("/")[0].replace("-"," ")
        context=" ".join(story.split())
        combined=" ".join((title,pitch,context))
        if topical or BLOCK.search(combined):
            reasons["mixed_or_scope_guard"]+=1
            residual.append({**row,"reason":"mixed_or_scope_guard"})
            continue
        direct=title+" "+pitch
        for key,categories,basis,product,support in TYPES:
            if family not in categories or not (named:=product.search(direct)):
                continue
            # Keep the offer wording local, and require a second corroborating detail.
            confirmed=None
            for match in product.finditer(context[:9500]):
                interval=context[max(0,match.start()-150):match.end()+180]
                if not FINANCES.search(interval):
                    continue
                second=next((m for m in support.finditer(interval) if m.group().casefold() not in match.group().casefold()),None)
                if second:
                    confirmed=(named,match,second,interval)
                    break
            if confirmed:
                a,b,c,interval=confirmed
                decisions.append({**row,"status":"excluded","rule":key,"basis":basis,
                                  "evidence_terms":[a.group(),b.group(),c.group()],"audit_pitch":pitch,
                                  "audit_story_excerpt":interval})
                rules[key]+=1
                break
        else:
            reasons["explicit_offer_not_detected"]+=1
            residual.append({**row,"reason":"explicit_offer_not_detected"})
    args.output.write_text(json.dumps({"input_counts":base["counts"],"rules":rules,"pending_reasons":reasons,
                                       "rows":decisions,"residual":residual},ensure_ascii=False))
    print("accepted_for_audit",len(decisions),rules,"pending",len(residual),reasons)


if __name__=="__main__":
    main()
