"""Classify distinctive closed-format offers, with holds for regional/mixed evidence."""
from collections import Counter,defaultdict
import json
import re
import sqlite3

from creator_cache import root
from creator_local_language import records,make_row,regional,rpg
from review_join import normalize

LOCAL_MAP_OR_MIXED = re.compile(
 r"\b(?:hex(?:es|crawl\w*|agonal\w*|[- ](?:tile|map|grid|crawls?))|sandbox|"
 r"(?:(?:wilderness|overland|world|regional|campaign|travel|modular|exploration) (?:maps?|rules?|tiles?|systems?|toolkit|screens?|procedures?|setting|worlds?|terrain))|"
 r"maps?|mapbuilding|mapmaking|mapmaker|cartograph\w+|terrain|scenery|buildings?|tiles?|settlement (?:builder|generation)|explor\w+ procedur\w+|"
 r"campaig[nñ] setting|worldbuilding (?:guide|kits?|toolkit|generator)|"
 r"game ?masters?|campaign guide|rulebooks?|handbooks? for (?:players|the referee)|sourcebooks?|"
 r"starter sets?|one[- ]shots?|zines?|journaling|companion (?:game|adventure|supplement)|"
 r"supplement|for your next adventure|tabletop (?:role[- ]playing|rpgs?)|"
 r"adventure module|character (?:sheets?|classes|creation)|d20|roll20|foundry vtt|"
 r"5e|d\s*&\s*d|dnd|pathfinder|shadowdark|osr|old[- ]school essentials|"
 r"standalone expansion|bonus content|also includes? (?:a |an )?(?:book|game|dice|miniatures?|figurines?)|"
 r"storytelling game|and much more|and more to come|separate add[- ]on|"
 r"stretch goals?\b[^.!?]{0,40}\b(?:game|rules?|expansion|map|setting)|"
 r"(?:books?|dice|games?|models?) and more\b)\b",re.I)
STL_SET = re.compile(
 r"\b(?:miniatures?|figurines?|diorama|busts?|models?|statues?|heroes|monsters|"
 r"goblins?|orcs?|elves|gnomes?|knights?|dragons?|soldiers?|cyborgs?|warriors?|"
 r"orc|elf|dragon|bust|battlemechs?|figures|wargaming squads?|character models?)\b",re.I)
STL_MEDIUM = re.compile(
 r"\b(?:stl files?|stls|pre[- ]supported stl(?: files?)?|"
 r"(?:downloads?|files?|digital) (?:for (?:your )?)?3d print(?:ers?|ing)?|"
 r"3d print(?:able|ed) (?:miniatures?|figures?|busts?|statues?|models?|sculpts?)|"
 r"3d (?:sculpts?|sculptures?) (?:ready|for|made) (?:to |for )?(?:3d )?print(?:ing)?)\b",re.I)
STL_CONCRETE = re.compile(
 r"\b(?:\d{1,2}\s?(?:mm|cm|scale)|\d+\s+(?:pre[- ]supported |unique |digital |printable |different )*(?:stl(?:s| files?)?|models?|figurines?|miniatures?|"
 r"figures?|characters?|busts?|statues?)|"
 r"pre[- ]supported|presupported|unsupported (?:and|or|files)|(?:for|on a|with|on your) resin print(?:er|ing)?|"
 r"resin miniatures?|FDM printers?|32mm scale|28mm scale|rescaled|multipart|"
 r"sculpted in (?:ZBrush|Blender)|static pose|dynamic poses?|multiple poses?|"
 r"interchangeable (?:heads|poses|arms|weapons)|display bust|tabletop[- ]scale)\b",re.I)
STL_HOLD = re.compile(r"\b(?:rpg|rpgs|ttrpg|ttrpgs|rules?|stats?|encounters?|locations?|plot hooks?|scenarios?|modules?|adventure series|campaign companion|guidebook|dungeon|build your own (?:adventure|world|campaign|dungeon))\b",re.I)
SCREEN_PLAY = re.compile(
 r"\b(?:available on Steam|Steam (?:game|release|demo|page|early access)|(?:launch\w*|releas\w*|playable) (?:for|on) (?:PC|Windows|Steam|Switch|PlayStation|PS[45]|Xbox|MacOS|Linux|iOS|Android)|"
 r"(?:for|on) (?:PC|Windows|Steam|Nintendo Switch|PlayStation|PS[45]|Xbox|MacOS|Linux|iOS|Android) (?:and|or|\&|with|where)|"
 r"(?:Windows|PC|Nintendo Switch|PlayStation|Xbox|Android|iOS) (?:video game|computer game|version|demo)|"
 r"video game (?:for|on|developed with)|PC game|computer game|mobile (?:video )?game|"
 r"video game developed|(?:Unity|Unreal Engine|Godot|RPG Maker) (?:video game|game|engine))\b",re.I)
SCREEN_CONCRETE = re.compile(
 r"\b(?:platform(?:er|ing)|controller|gamepad|input (?:device|system)|"
 r"2d|3d|pixel (?:art|graphics)|tilesets? for (?:Unity|Godot|Unreal Engine)|"
 r"animations?|speedrun|hack[- ]and[- ]slash|metroidvania|keyboard and mouse|"
 r"physics[- ]based|jump(?:ing)?|side[- ]scroll\w*|first[- ]person|third[- ]person|"
 r"single[- ]player|online co[- ]op|multiplayer mode|inventory management|"
 r"real[- ]time|turn[- ]based|game engine|platformer|levels?|"
 r"downloadable (?:demo|build)|Steam keys?|itch\.io build|"
 r"procedurally generat\w+ levels?|rogueli(?:k|t)e|"
 r"(?:arcade|retro|point[- ]and[- ]click|top[- ]down) (?:game|graphics|adventure))\b",re.I)
SCREEN_HOLD = re.compile(r"\b(?:table[ -]?top|pencil and paper|pen and paper|physical (?:deck|game)|print[- ]and[- ]play|board[- ]games?|card[- ]games?|rpg (?:tool|aid|players?))\b",re.I)
FINITE_BOOK = re.compile(
 r"\b(?:signed (?:copies|hardbacks?|hardcovers?|paperbacks?)|sprayed edges|sprayed book edges|"
 r"stenciled edges|stencilled edges|foiled (?:hardbacks?|hardcovers?|dustjackets?|dust jacket|covers?)|"
 r"foil(?:ed|ing) (?:cover|dust jacket|dustjacket|book|hardcover)|foil stamping|"
 r"custom endpapers?|illustrated endpapers?|gilded endpapers?|"
 r"(?:faux )?leather[- ]bound (?:edition|book)|cloth[- ]bound (?:edition|book|hardcover)|"
 r"(?:\d+[- ]page|[0-9]+ (?:[a-z]+ ){0,2}pages? (?:of |with |full[- ]colou?r))"
 r"|paperback (?:book|edition|copy)|hardcover (?:book|edition|copy)|"
 r"graphic novel|romance novels?|fantasy novels?|"
 r"story collection|poetry collection)\b",re.I)
FINITE_CONTENT = re.compile(
 r"\b(?:for (?:readers|fans of|kids|children)|a story (?:about|that|following)|"
 r"tells? the story|tale (?:about|of)|based on (?:a true story|the life of)|"
 r"(?:story|stories|art|illustrations?|photographs?|poems?|poetry|recipes?) (?:about|from|of|by|for|and)|"
 r"(?:comic|book|story) (?:series|collection)|story arc|novels?|graphic novels?|"
 r"romantasy|chapters?|memoir|poetry|illustrated (?:book|story|alphabet)|"
 r"read[- ]along|easy to read|record\w+ (?:from|of)|"
 r"comics?|manga|photobook|portraits?|coffee[- ]table book|"
 r"fiction|nonfiction|for ages \d|case studies|"
 r"workbook(?:s)? for|readers?|illustra\w+ (?:on|by|of)|"
 r"limited edition printing|book\s*\d+|cloth bound|hardback book|hardcover book|paperback book)\b",re.I)
BOOK_HOLD=re.compile(r"\b(?:role[- ]playing|tabletop|gameplay|card game|board ?game|gamebook|"
 r"interactive fiction|make choices|choose your own|hexes|player characters|"
 r"setting creator|monster stats|game lore|Pokedex|Pok[eé]mon|stat blocks?|"
 r"eldritch|Cthulhu|fund.*\bgame\b|fiction.*\bmap\b|field guide (?:to|of) (?:fantasy |magical |fictional )?(?:monsters|creatures|dragons)|"
 r"illustrated bestiary|fantasy bestiary|rpg|ttrpg)\b",re.I)
PRINT_CATEGORY=("publishing/","comics/","art/illustration","art/mixed media","photography/")
MINI_CATEGORY=("games/","art/","design/","technology/3d printing","crafts/")
VIRTUAL_CATEGORY=("games/","technology/","art/digital art")
fmt=(
 ("defined_miniature_model_only",MINI_CATEGORY,STL_MEDIUM,STL_SET,STL_CONCRETE,STL_HOLD),
 ("executable_screen_game",VIRTUAL_CATEGORY,SCREEN_PLAY,SCREEN_CONCRETE,None,SCREEN_HOLD),
 ("fixed_narrative_or_art_edition",PRINT_CATEGORY,FINITE_BOOK,FINITE_CONTENT,None,BOOK_HOLD),
)

def classify(data):
    for name,prefix,first,second,third,extra_hold in fmt:
        if any(LOCAL_MAP_OR_MIXED.search(r[1]+" "+r[6]) or extra_hold.search(r[1]+" "+r[6])
               or (name!="executable_screen_game" and rpg.search(r[1]+" "+r[6]))
               or regional.search(r[1]+" "+r[6]) for r in data):
            continue
        for r in data:
            t,p=r[1],r[6]
            if not r[3].startswith(prefix) or len(p)<34:continue
            if (fmt_hit:=first.search(p)) is None:continue
            rest=p[:fmt_hit.start()]+" "+p[fmt_hit.end():]
            secondary=second.search(rest)
            if secondary is None and name=="defined_miniature_model_only":
                secondary=second.search(t)
            if secondary is None:continue
            if third and (technical:=third.search(rest)) is None:continue
            details=f"{fmt_hit.group()!r} and distinct identifying detail {secondary.group()!r}"
            if third:details+=f", with fabrication detail {technical.group()!r}"
            return r,"E:creator_explicit_"+name,"The creator pitch specifies "+details+"."
    return None

def main():
    db=sqlite3.connect(root/"1621-creator-cache.sqlite")
    duplicate_pitch=defaultdict(set)
    duplicate_title=defaultdict(set)
    duplicate_route=defaultdict(set)
    for k,t,p,u in db.execute("SELECT k,title,pitch,route FROM archives"):
        if p:duplicate_pitch[normalize(p)].add(k)
        duplicate_title[normalize(t)].add(k)
        if u:duplicate_route[u].add(k)
    closed=set()
    for ch in "abcd":
        closed.update(x["native_id"] for x in json.loads((root/f"1621-purpose-{ch}.json").read_text())["rows"])
    closed.update(x["native_id"] for x in json.loads((root/"1621-creator-local-language.json").read_text())["rows"])
    hits=[];audit={};pending=[];counts=Counter()
    for k,variants in records():
        if k in closed:continue
        found=classify(variants)
        if not found:continue
        r,status,basis=found
        row=make_row(r,status,basis)
        if len(duplicate_pitch[normalize(r[6])])>1 or len(duplicate_title[normalize(r[1])])>1 or len(duplicate_route[r[5]])>1:
            pending.append({**row,"status":"pending","basis":"Hold shared campaign title, pitch or route until relaunch or alias is established."})
            continue
        hits.append(row)
        counts[status,r[11]]+=1
        audit[k]=r[6]
    hits.sort(key=lambda r:(r["status"],r["launch_year"],r["native_id"]))
    (root/"1621-creator-specific-media.json").write_text(json.dumps({"rows":hits,"pending":pending,"audit":audit,"counts":{"|".join(k):v for k,v in counts.items()}},ensure_ascii=False))
    print(len(hits),len(pending),counts)

if __name__=="__main__":
    main()
