"""Credit original Kickstarter descriptions of identifiable computer games."""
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

tabletop=terms(
    r"table.?top|jdr|ttrpg\w*|dungeons?\s*(?:and|&)\s*dragons?|"
    r"dnd|d&d|dice\s+set|printed cards|printable|print and play|"
    r"playable deck|deck construction kit|"
    r"physical board |board games?|card game on the table|"
    r"table of players|personnage papier|pen.and.paper|pencil and paper|"
    r"miniature figurines?|miniatures board game|"
    r"rulebooks?|character sheets?|hand painted minis?|"
    r"sessions? for your group|sessions? at the table|"
    r"dm manual|gm mode|game masters?|"
    r"rollensp\w*|jeu de r[oô]le sur table|"
    r"screenless|without a screen|"
    r"digital and physical games?|"
    r"computer assisted tabletop|vtt|foundry vtt|"
    r"tilesets?|game tiles|game map editor|hex map editor|hex crawl|"
    r"hexcrawl\w*|cartograph\w*|asset packs?|"
    r"virtual reality tabletop|mak\w* maps|terrain editors?|"
    r"level editors?|tool for gms?|game masters? assistant|play by post tabletop|"
    r"comic about|artbook about|documentary about|"
    r"gaming tables?|video game reviews?|gaming conventions?|tag tournaments?|"
    r"game server hosting for|engine to build your own|"
    r"game design school|support the esports team|"
    r"video game museum|game preservation project|interactive tabletop|key holder|key rack|jigsaw puzzles?|unlock tv mode|portable monitors?|controller hardware|console grips?|hand grips?|joystick controller|drum controller|wireless controller|console key|games? and pins|pin badge|emulators?|portable console kit|youtube (?:project|channel)|trophy website|gaming fan community|anime and arcade game"
)
sources=terms(
    r"ms.dos|steam(?:\s+greenlight)?|windows|nintendo switch|nintendo|"
    r"dreamcast|playstation|ps4|ps5|ps vita|steam demo|xbox|"
    r"snes|nes|nes cartridge|gameboy|game boy|sega|"
    r"computer game|video game|videogame|"
    r"pc game|mobile game|android|ios|"
    r"web browser|html5|browser game|flash game|"
    r"godot|unity engine|unreal engine|"
    r"rpg maker|game maker studio|fps game|"
    r"point.and.click|2d|3d|online play|online game|"
    r"local multiplayer|online multiplayer|server based|mmo|mmorpg|"
    r"shooter|platformer|metroidvania|roguelike"
)
operation=terms(
    r"side.scrolling|third.person|first.person|server|gameplay|"
    r"procedurally generat\w* (?:dungeons|levels|rooms)|"
    r"fps|jump\w+|keyboard|mouse|controller|controller layouts?|"
    r"screen\w*|playable demos?|boss fights?|"
    r"bosses|combos|run and gun|"
    r"craft\w*|combat|fight|puzzles?|player\w* mode|"
    r"multiplay\w*|single.player|save the game|"
    r"singleplayer|story campaign|characters?|upgrades?|"
    r"levels?|graphics|drawn sprite\w*|pixel art|sprite animations?|"
    r"artificial intelligence|bit graphics|bit pixels|"
    r"console|pc only|pc and mac|physical cartridges?|"
    r"digital download|downloadable builds?|sound engine|"
    r"unlock\w*|online worlds?|evolving game world|"
    r"map zones?|open worlds?|share your scores?|handheld|"
    r"ships in combat|customize your character|"
    r"combat mechanics|mobile phone|phone screen|gamers?|"
    r"pixel\w*|input system|game levels?|play as|follow (?:the|his|her) storyline|"
    r"explor\w*|action scenes?|take control of|projectiles?|"
    r"game modes?|storyline|on (?:pc|mac|ios|android)|"
    r"choose a character|new challenges|soundtrack|"
    r"cutscenes?|game code|steam release|pc download"
)
graphic_novel_risk=terms(
    r"mixed.media|roleplayed campaign|board game inspiration|"
    r"fund a tournament|table build|supplementary card deck|"
    r"game engine package|rewards include competing games|"
    r"printing costs|a live escape room|"
    r"rendering program|concept kit|studio equipment|"
    r"studio rent|crowdfunding a game company|\blive action rpg\b|arcade mobile game with characters from series|media support|site web|playstation gamers family"
)
digital_category=terms(r"video games|mobile games|digital games|web games|gaming software")
strong_media=terms(r"computer game|video game|videogame|pc game|mobile game|browser game|playstation|xbox|steam|switch|rpg maker|nintendo|game boy|gameboy|nes cartridge")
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
        corpus=" ".join((title,pitch,*map(clean,row.get("alternate_offer_texts",[]))))
        if tabletop.search(corpus) or graphic_novel_risk.search(corpus):
            continue
        if not (platform:=sources.search(pitch) or sources.search(title)):
            continue
        remainder=pitch[:platform.start()]+" "+pitch[platform.end():] if platform.string is pitch else pitch
        if not (fact:=operation.search(remainder)) or (platform.group().casefold() in {"2d","3d"} and not terms(r"games?|gaming|jrpg|pixel art|sprite\w*|playable").search(title+" "+pitch)):
            continue
        if not (digital_category.search(category) or strong_media.search(pitch) and strong_media.search(title)):
            continue
        rule="identified computer or console gameplay format"
        row.update(status="excluded_explicit_non_target_offer",rule=rule,digital_medium=platform.group(),digital_operation=fact.group())
        row.pop("alternate_offer_texts")
        print(json.dumps(row,ensure_ascii=False),file=stream)
        groups[platform.group().casefold()].append([row["native_id"],title,pitch,platform.group(),fact.group(),category])
rng=random.Random(920)
qa.write_text(json.dumps({key:{"count":len(value),"sample":rng.sample(value,min(10,len(value)))}
                           for key,value in groups.items()},ensure_ascii=False,indent=2)+"\n")
