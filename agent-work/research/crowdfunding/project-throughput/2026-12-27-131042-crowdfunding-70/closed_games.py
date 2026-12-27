"""Credit closed board-game mechanics or standalone physical game accessories."""
from collections import defaultdict
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

source,out,qa,*previous=map(Path,sys.argv[1:])
closed={row["native_id"] for p in previous for row in map(json.loads,p.open())}

def terms(value):
    return re.compile(r"\b(?:"+value+r")\b",re.I)

campaign_context=terms(
    r"roles for players|play a character|create your character|"
    r"character generation|character creation|character sheets?|"
    r"campaign play|campaign setting|campaign books?|"
    r"campaign guides?|campaign progression|"
    r"campaign mode|campaign expansion|world exploration|"
    r"play through a campaign|long term campaigns?|"
    r"improvised world|ttrpg|rpg\w*|jdr|"
    r"role.?play\w*|rollensp\w*|dungeons?|"
    r"dnd|d&d|5e|d20|pathfinder|mausritter|"
    r"shadowdark|hex\w*|cartograph\w*|sandbox|"
    r"world[ -]?build\w*|map\w*|"
    r"region(al)?|explore a land|wilderness|"
    r"expedition adventures?|adventure module|"
    r"players? in a shared story|"
    r"mapless combat|rpg add.on|"
    r"adventures? for your (?:group|friends)|"
    r"team of adventures|play with a referee|"
    r"open storyline|encounter tables?|campaign deck|"
    r"randomize adventures|virtual tabletop|"
    r"choose your own|"
    r"generat\w*|modular regional tiles?|"
    r"narrative card game|randomized content|"
    r"conversations? and choices change the world|"
    r"game masters?|one.shots?|expansion module|"
    r"rpg campaigns?|tactical terrain|local campaign|"
    r"new world to explore|bestiaries|our other games|"
    r"games? (?:from|and) .* publishers|multi.media|"
    r"relaunch|reboot|porting to|adapts the tabletop"
)
mixed_digital=terms(
    r"ios|android|pc games?|video games?|3d videogame|"
    r"steam|playstation|nintendo switch|"
    r"table.?top simulator|mmo|game engine|godot|"
    r"download.*software|software|apps?|"
    r"game designer kit|games showcase|"
    r"kickstarter seminar|board game reviews|"
    r"museum exhibit|dice manufacturing|"
    r"artist collaboration pack|advertise this game"
)
game_format=terms(
    r"card games?|board games?|strategy game|board ?games?|party game|"
    r"deck.building game|deckbuilder|trick.taking|"
    r"chess set|checker set|jigsaw puzzle|family games?|"
    r"party card deck|race game|square board|boardgame|"
    r"playing cards|poker deck|deck of cards"
)
rule_evidence=terms(
    r"tricks? won|follow suit|suit matching|"
    r"take turns drawing|"
    r"guess the (?:word|phrase|answer|animal|secret)|"
    r"guess your opponents|point for each correct|"
    r"bid for|bidding auction|"
    r"tableau|tableau building|"
    r"guessing game|charades|"
    r"place your workers|place a worker|worker placement|"
    r"roll and move|roll.and.write|"
    r"draft cards|drafting game|"
    r"guess identities|secret roles?|hidden roles|"
    r"social deduction|race to collect|match cards|"
    r"the first person to|first player to|first team to|most points wins|"
    r"reach the finish|score as many|scoring points|score points|"
    r"points by collecting|take control of the board|"
    r"collect the most|collect points|"
    r"play a card|play cards on|turn order|take turns|"
    r"share a deck|hold the cards|draw a card|"
    r"chess pieces|queen sacrifice|checkmate|tile matching|"
    r"match three|tile.laying game|poker chips|"
    r"bluff\w*|word games?|word matching|"
    r"survive as long as possible|shuffle the deck|"
    r"quick rounds|compete to gather|"
    r"hand of cards|game ends when|discard pile|"
    r"deal a hand|poker style|"
    r"blackjack|ace of spades|52.card|standard 52|tarot|"
    r"pegging|cribbage|hilarious answers?|"
    r"memorize sequences|longest continuous chain|"
    r"spell words|create words|word building"
)
components=terms(
    r"silicone dice|acrylic dice|metal dice|stone dice|wooden dice|"
    r"liquid.core dice|resin dice|plastic dice|"
    r"gemstone dice|polyhedral dice|7.dice set|seven.dice set|"+
    r"hand.poured dice|dice with sharp edges|dice with rounded edges|glow in the dark dice"
)

component_format=terms(r"polyhedral|hand.poured|resin|gemstones?|machin\w+|precision.cut|metal|silicone|"
                       r"laser engrav\w*|laser etch\w*|galvaniz\w*|zinc|steel|"
                       r"acrylic|handmade|handcrafted|brass|copper|wood|"
                       r"filled cores?|liquid core|[1-9]\d{0,2}\s*mm|glitter|dice bag|packaged")
component_context=terms(
    r"hex\w*|maps?|cartograph\w+|campaign (?:module|setting)|"
    r"adventures?|character sheets?|a new game|comes with a game|"
    r"miniatures?|terrain|map creator|mapmaking|role.playing game we created|"
    r"game mechanics|dice rules|adventure module|"
    r"ttrpg (?:rulebook|gamebook)|supplement|campaign setting"
)
def clean(s):
    return " ".join(unicodedata.normalize("NFC",s or "").split())

groups=defaultdict(list)
with out.open("w") as stream:
    for row in map(json.loads,source.open()):
        if row["native_id"] in closed or not row.get("canonical_url") or not row.get("launch_utc"):
            continue
        title,pitch=clean(row["title"]),clean(row["pitch"])
        category=(row.get("category") or "")+" "+(row.get("subcategory") or "")
        if len(pitch.split())<6:
            continue
        versions=" ".join((title,pitch,*map(clean,row.get("alternate_offer_texts",[]))))
        if mixed_digital.search(versions):
            continue
        obj=components.search(pitch) or components.search(title)
        fact=component_format.search(pitch)
        if obj and fact and not component_context.search(versions):
            remain=pitch[:obj.start()]+" "+pitch[obj.end():] if obj.string is pitch else pitch
            if evidence := component_format.search(remain):
                fact=evidence
                rule="named material and production details of standalone dice"
            else:
                obj=None
        else:
            obj=None
        if not obj:
            if campaign_context.search(versions):
                continue
            obj=game_format.search(pitch) or game_format.search(title)
            if not obj:
                continue
            remain=pitch[:obj.start()]+" "+pitch[obj.end():] if obj.string is pitch else pitch
            fact=rule_evidence.search(remain)
            if not fact:
                continue
            rule="standalone card or board game with explicit closed mechanics"
        row.update(status="excluded_explicit_non_target_offer",rule=rule,
                   named_offer=obj.group(),format_detail=fact.group())
        row.pop("alternate_offer_texts")
        print(json.dumps(row,ensure_ascii=False),file=stream)
        groups[rule].append([row["native_id"],title,pitch,obj.group(),fact.group(),category])
rng=random.Random(236)
qa.write_text(json.dumps({key:{"count":len(value),"sample":rng.sample(value,min(45,len(value)))}
                           for key,value in groups.items()},ensure_ascii=False,indent=2)+"\n")
