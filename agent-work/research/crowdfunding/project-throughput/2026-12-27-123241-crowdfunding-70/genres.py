"""Credit identifiable print, board/card and scale-restricted miniature Kickstarter offers."""
from collections import Counter
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

src, blocked, dest, qa = map(Path,sys.argv[1:])
used={r["native_id"] for r in map(json.loads,blocked.open(encoding="utf-8"))}

def rx(p):
    return re.compile(r"\b(?:"+p+r")\b",re.I)

map_risk=rx(
    r"hex(?:es|esque|agonal|crawl\w*|grid\w*|map\w*|plor\w*)?|point.?crawl|maps?|"
    r"wilderness exploration|wilderness travel|cartograph\w*|world.?build\w*|"
    r"regional exploration|overland|world maps?|terrain generation|"
    r"regional terrain|world atlas|sandbox|settings?|campaign books?|"
    r"campaign guide|a new campaign system|choose your own|"
    r"make your own (?:adventure|journey|campaign|region)|west marches"
)
game_risk=rx(
    r"dungeons?|dnd|d&d|5e|d20|rpgs?|ttrpgs?|role.?play\w*|"
    r"table.?top|jdr|rollenspiel|ose|shadowdark|pathfinder|mausritter|"
    r"gms?|gamer kit|game masters?|farm game|dice games?|"
    r"game rules|scenario packs?|add.ons? for the game|interactive fiction|"
    r"physical games?|gamebooks?|game master|book of encounters|adventure module"
)
fixed_book=rx(
    r"illustrated (?:memoir|poetry|non.fiction|story book)|"
    r"coffee.table book|coffeetable book|"
    r"kickstarter exclusive (?:paperback|hardcover|hardback)|"
    r"special edition (?:hardcover|paperback|hardback)|"
    r"novel(?:la)? set in|novel(?:la)? about|romance novels?|"
    r"chronicles (?:of my|my life)|non.fiction book|"
    r"first novel|first memoir|first novellette|a heartwarming novella|"
    r"collection of (?:short stories|personal essays|poems|illustrated poems)|"
    r"bound (?:collection|volume)|hardcover volume|personal essays|"
    r"poetry (?:chapbook|anthology|collection)|"
    r"cookbook|book of recipes|bill of fare|"
    r"comic book|graphic novel|graphic memoir|a comic about|"
    r"comic series|four.issue comic|original manga|anthology of comics|"
    r"paperback novels?|novel trilogy|the complete novels?|"
    r"trade paperback|paperback bundle|limited.edition hardback|"
    r"novel in verse|illustrated hardback|graphic non.fiction|"
    r"documentary photography book|celebrity memoir|literary anthology|"
    r"group poetry|e.book collection|kitchen recipes"
)
print_facts=rx(
    r"cover art|edge printing|gilded edges|hardcover|hardback|"
    r"paperback|printed copies|printing|ebook|e.book|"
    r"print edition|publication|publish|readers?|color pages?|"
    r"full colou?r|original illustrations?|independent publisher|"
    r"pages?|signed|signed copies|written|writing|authors?|writer|"
    r"illustrated|collected|bound|binding|paper stock|storytelling|"
    r"poems|essays|short stories|manga|romance|sparkling illustrations"
)
specific_board=rx(
    r"deck.building card game|bag.building board game|auction board game|"
    r"auction and bidding game|bidding board game|abstract strategy game|"
    r"family board game|worker placement|worker.placement game|"
    r"educational card game|dice placement board game|"
    r"set collection card game|collectible card game|poker deck|"
    r"part(y|ies) card game|drinking card game|single.deck card game|"
    r"trick.taking game|trick.taking card game|social deduction game|"
    r"pattern matching game|board game of deduction|playing cards|"
    r"jeu de 54 cartes|52.card deck|54.card deck|deck of 52|tarot deck|"
    r"tarot card deck|oracle deck|tarot cards|chess set|premium chess|"
    r"hardwood chess|chess pieces|classic domino set|"
    r"standard poker.size|jigsaw puzzles?|cooperative jigsaw puzzle"
)
board_mechanic=rx(
    r"hand of cards|card hands|draw cards|draw a card|bidding|"
    r"place (?:a|your) workers?|worker placement|deck.building|"
    r"standard sized|poker size|casino quality|marked deck|"
    r"cardistry|divinat\w*|major arcana|minor arcana|cartomancy|"
    r"foil|poker|playing card stock|linen finish|52 cards|"
    r"54 cards|78 cards|22 cards|custom courts?|"
    r"take turns|turns consist|tricks?|hidden roles|"
    r"guess the word|word guessing|race to collect|match cards|"
    r"set collection|flip cards|hand management|rounds? of play|"
    r"play cards|order of cards|card drafting|tableau building|"
    r"rule cards|token economy|deduction|bluff\w*|cooperative|"
    r"back of the cards|chess board|piece puzzle|complete the puzzle"
)
contained_sculpt=rx(
    r"(?:10|15|20|25|28|30|32|35|54|60|75|90|120)\s*mm|1\s*:\s*(?:144|100|72|64|56|48|35|32|24|16|12|10)|"
    r"helmet files|busts?|jewellery stl|tattoo miniature|"
    r"character bust|display bust|scale replicas?|replacement heads|"
    r"diorama model|bust display|miniature figures?|action figures?|"
    r"sculpted figure|figurines?|resin models?"
)
sculpt_medium=rx(
    r"stl files?|printable stl|3d files?|miniatures?|"
    r"3d print\w*|pre.supported|printable models?|resin printers?|"
    r"resin miniatures?|plastic model|unpainted miniatures?|"
    r"model scale|kitbash\w*|assembled miniatures?|"
    r"scale models?|garage kit|miniature models?|"
    r"physical mini|resin casts?|painted models?"
)
sculpt_only=rx(
    r"paint\w*|assembly|sculpt\w*|statues?|figures?|busts?|"
    r"figurin\w*|resin|plastic|soldiers?|warriors?|"
    r"vehicles?|tanks?|infantry|models?|files?|parts?|heads?|"
    r"guns?|weapons?|armor|armour|uniforms?|pose\w*|weapons?|"
    r"basing|kit\w*|figures|bust|cavalry|platoon|squad|regiment"
)
uncertain_sculpt=rx(
    r"scene packs?|landscapes?|ruins?|village|town maps?|"
    r"desert set|tiles?|casts? cities|mountains?|buildings?|"
    r"castle floor|modular environments?|river systems?|terrain|"
    r"environmental kit|scenario|book|campaign|collection of adventures|"
    r"vehicles? and town|for the entire game|official adaptation"
)
def clean(text):
    return " ".join(unicodedata.normalize("NFKC",text).split())
def match(first,second,title,pitch):
    one=first.search(pitch)
    two=second.search(pitch)
    if one and two and (one.end()<=two.start() or two.end()<=one.start()):
        return one.group(), two.group()
    one=first.search(title)
    if one and two:
        return one.group(),two.group()
    return None

counts=Counter()
samples={}
rng=random.Random(2712)
with src.open(encoding="utf-8") as file, dest.open("w",encoding="utf-8") as out:
    for row in map(json.loads,file):
        if row["native_id"] in used:
            continue
        title,pitch=clean(row["title"]),clean(row["pitch"])
        body=f"{title} {pitch} "+" ".join(row.get("alternate_offer_texts",()))+" "+(row.get("profile_blurb") or "")
        if map_risk.search(body) or len(pitch.split())<6:
            continue
        reasons=[]
        if not game_risk.search(body):
            reasons.append(("fixed publication evidenced by format and printing details",fixed_book,print_facts))
            reasons.append(("bounded deck or tabletop mechanics with a specific physical format",specific_board,board_mechanic))
        if sculpt_only.search(pitch) and not uncertain_sculpt.search(body):
            reasons.append(("independently specified miniature or figure at model scale",contained_sculpt,sculpt_medium))
        for label,first,second in reasons:
            found=match(first,second,title,pitch)
            if not found:
                continue
            row.update(status="excluded_explicit_non_target_offer",rule=label,
                       evidence_phrase=found[0],corroborating_operation=found[1])
            row.pop("alternate_offer_texts",None)
            counts[label]+=1
            keep=samples.setdefault(label,[])
            if len(keep)<18:
                keep.append(row)
            elif (n:=rng.randrange(counts[label]))<len(keep):
                keep[n]=row
            print(json.dumps(row,ensure_ascii=False),file=out)
            break
qa.write_text(json.dumps({"rules":counts,"samples":samples},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
