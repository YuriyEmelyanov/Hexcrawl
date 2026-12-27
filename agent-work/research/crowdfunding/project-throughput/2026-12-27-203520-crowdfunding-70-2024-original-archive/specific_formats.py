"""Screen definite non-regional game and accessory formats across all archived categories."""
import argparse
from collections import Counter, defaultdict
from html import unescape
import json
from pathlib import Path
import random
import re
import unicodedata

def rx(part):
    return re.compile(r"\b(?:"+part+r")\b",re.I)

def normalize(text):
    return " ".join(unicodedata.normalize("NFKC",unescape(text or "")).replace("’","'").split())

STRONG_RISK=rx(
    r"hexcrawl\w*|hex\s*[- ]?\s*(?:maps?|grid|agons?|crawl\w*|tiles?)|"
    r"regional (?:maps?|terrain|wilderness|campaigns?)|overland (?:maps?|travel|adventure)|"
    r"wilderness (?:crawl|exploration)|procedurally generat\w*|"
    r"cartograph\w*|map (?:maker|editor|generator|builder)|"
    r"adventure module|scenario (?:book|pack)|campaign setting|"
    r"gamebook|solo role.play\w*|sourcebook|campaign guide|"
    r"dungeon (?:generat\w*|geomorph\w*|map|crawl\w*)|"
    r"exploration (?:rules|procedures)|rules (?:supplement|book)|"
    r"new playable species|new classes|player character|create (?:your|a) world|"
    r"world.?build\w*|terrain generator|map tiles?|possible map scenarios|"
    r"map pack|modular map|sandbox|seek treasure across the|"
    r"one shot|one.shot adventures?|starter adventure|ready.to.play adventures?|"
    r"include[sd]? (?:a|the|our) (?:ttrpg|rpg|game|book|map)|"
    r"companion (?:adventure|rpg|gamebook|rpg book)|"
    r"pack (?:with|of) maps?|bundle (?:with|of)|bundles? include|"
    r"rpg (?:system|rulebooks?|setting|campaign)|"
    r"plus (?:an?|the) (?:map|rules|RPG|mini.?campaign)|"
    r"relaunch\w*|relaunched|cancelled and back|"
    r"previous campaign|came back to kickstarter|"
    r"carte[s]? (?:hexagonales?|r[eé]gionales?|du monde)|"
    r"jeu de r[oô]le (?:complet|solo)|g[eé]n[eé]rateur de cartes|"
    r"mapas? hexagonales?|herramienta de cartograf[ií]a|spielhilfe f[uü]r"
)
DIGITAL_RISK=rx(r"ttrpg|dnd|d\s*&\s*d|tabletop (?:rpg|role|companion)|"
                r"virtual tabletop|game masters?|dm tools?|"
                r"roll20|foundry vtt|vtt module|virtual table|"
                r"adapta\w* (?:to|into) (?:a|the) (?:tabletop|board)|"
                r"cross.media|enhances physical play")
ACCESSORY_RISK=rx(r"world dice|encounter dice|quest dice|terrain dice|atlas dice|"
                  r"region dice|travel dice|map dice|story dice|dungeon dice|"
                  r"survival dice|random tables?|generator|rollable|"
                  r"polyhedral dice (?:game|rpg)|"
                  r"lands? tiles?|map|battle map|playmat|adventure included")

FORMS={
    "fixed_jigsaw_puzzle": (
        r"(?:\d{2,5}|[1-9],\d{3})[ -]?(?:pieces?|pc)[ -]+(?:jigsaw )?puzzles?|jigsaw puzzles?",
        r"(?:pieces?|pc)\b|\d{2,5}|illustrat\w*|photo\w*|wooden|"
        r"puzzle cut\w*|assembled|posters?|piece count|jigsaw|sceni\w*",
    ),
    "standard_playing_card_deck": (
        r"standard (?:playing cards?|poker deck)|poker (?:deck|cards?)|"
        r"bicycle (?:playing cards?|deck)|playing cards?|"
        r"baraja (?:espa[ñn]ola|francesa)|cartes [àa] jouer|jeu de poker",
        r"\b52 (?:custom |standard |traditional |playing )?cards?\b|"
        r"\b54 (?:custom |standard |traditional |playing )?cards?\b|"
        r"(?:two|2) jokers?|uspcc|united states playing card company|"
        r"printed by (?:bicycle|cartamundi)|poker size|"
        r"(?:hearts|diamonds).{0,55}(?:spades|clubs)|"
        r"54 cartes|52 cartes|cartes de poker|52 naipes",
    ),
    "standard_tarot_deck": (
        r"tarot (?:card[s]? |cards? )?(?:decks?|cards?)|78.card tarot|"
        r"tarot illustr[eé]|baraja de tarot",
        r"78 (?:full[y]? )?(?:illustrated |printed |unique )?cards?|"
        r"major and minor arcana|major & minor arcana|"
        r"major arcana|minor arcana|arcanes? majeurs?|arcanos? mayores?|"
        r"card stock|card backs|tuck box|tarot readings?",
    ),
    "classic_chess_equipment": (
        r"chess (?:boards?|sets?|pieces|clocks?)|"
        r"(?:wooden|magnetic|folding|pocket) chess|"
        r"[eé]chiquiers?|jeu d.[eé]checs|ajedrez|scacchiera",
        r"chess pieces|classic chess|traditional chess|"
        r"kings? and queens?|pawns?|\b64 squares\b|"
        r"staunton|wood|marble|fold\w*|magnetic|"
        r"tournament|clock\w*|pi[eè]ces d.[eé]checs|tablero",
    ),
    "traditional_backgammon_or_dominoes": (
        r"backgammon (?:boards?|sets?|tables?)|domino(?:es)? (?:sets?|tiles)",
        r"handcrafted|wooden|wood|traditional|case|carving|boxed|"
        r"leather|double.six|double.nine|pieces|included dice|"
        r"boards?|backgammon",
    ),
    "physical_collectors_dice": (
        r"(?:hand.cast|hand.?crafted|metal|resin|acrylic|glass|gemstone|"
        r"stone|crystal|sharp.edged?) (?:polyhedral )?dice\b|"
        r"polyhedral (?:dice|sets?)|sets? of dice",
        r"d4|d6|d8|d10|d12|d20|7.piece|7 pieces|"
        r"\bseven (?:dice|pieces)|material|engraved|casting|"
        r"solid (?:metal|stone)|resin|etched|acrylic|gemstone|"
        r"(?:printed|inlaid|painted) numbers",
    ),
    "physical_table_game_storage": (
        r"dice (?:trays?|towers?|bags?|vaults?|cases?)|"
        r"deck (?:boxes?|sleeves?)|(?:board )?game organizers?",
        r"leather|felt|acrylic|hardwood|walnut|engraved|magnet\w*|"
        r"holds? up to|収納|silicone|metal|fabric|"
        r"foldable|folding|stackable|lining|storage|"
        r"roll\w* (?:your|the) dice|protect (?:your|the) cards?",
    ),
    "physical_art_miniature_display": (
        r"(?:figurines?|resin busts?|display busts?|scale models?|"
        r"miniature (?:statues|sculptures|figures)|"
        r"\d{2,3}mm (?:figures|miniatures)|"
        r"model (?:kit|railway|railroad)|train set)",
        r"\b(?:\d{2,3}\s*mm|1\s*:\s*\d{2,3})\b|"
        r"resin cast\w*|paint\w*|printed in resin|"
        r"display|print.stl|peinture|figur\w* peinte[s]?|"
        r"sculpted|collectors?|unpainted|airbrus\w*|"
        r"assembly required|model rail\w*",
    ),
    "fixed_electronic_game": (
        r"(?:pc|mobile|ios|android|switch|console|steam) (?:video )?games?|"
        r"video games?|videogames?|(?:action|arcade|retro|2d|3d) platformers?|"
        r"visual novels?|in.game expansion|virtual reality (?:video )?games?|"
        r"jeux? vid[eé]os?|videojuegos?|videogiochi|computerspiele?",
        r"steam |for (?:pc|mac|windows|linux|android|ios|switch|ps4|ps5|xbox)|"
        r"playstation|nintendo switch|unity engine|unreal engine|"
        r"steam key|android|app store|google play|pc build|"
        r"\b(?:pc|ios) release|downloadable (?:windows|pc) build|dreamcast|"
        r"sega genesis|amiga|commodore 64|game boy|nes cartridge|"
        r"super nintendo|linux version|gameboy|steam page",
    ),
    "real_world_clue_event": (
        r"escape rooms?|escape games?|live puzzle rooms?|"
        r"jeu[x]? de piste|city scavenger hunts?|"
        r"outdoor escape adventures?|urban (?:puzzle|treasure) hunts?",
        r"(?:real|physical) (?:room|location)|(?:customers|visitors)\b|"
        r"tickets? (?:to|for)|r[eé]serv\w* (?:une|votre)|"
        r"walk around|walk through|neighbou?rhood|city streets|"
        r"team of \d|local businesses|downtown|quartier|"
        r"\b(?:walk|navigate) (?:the|around|through) streets",
    ),
}
RULES={name:(rx(noun),rx(detail)) for name,(noun,detail) in FORMS.items()}
SUPPORT=rx(r"\b(?:our|my|a|an|the|this|new|premier|nouveau|"
           r"creat\w*|design\w*|financ\w*|support\w*|feature\w*|"
           r"drawn|printed|print run|launch\w*|fund\w*|mak\w*|"
           r"meet|own|buy|build\w*|produc\w*|projeto|first|handmade)\b")

def offer(row):
    title,pitch=normalize(row.get("title")),normalize(row.get("pitch"))
    if not (title and pitch and row.get("canonical_url") and row.get("launch_utc")):
        return None,None
    other=[normalize(row.get("profile_blurb")),*(normalize(t) for t in (row.get("alternate_offer_texts") or []) if isinstance(t,str))]
    combined=" ".join([title,pitch,*other])
    shared_risk=STRONG_RISK.search(combined)
    matches=[]
    for rule,(form,details) in RULES.items():
        artifact=form.search(pitch) or form.search(title)
        if not artifact:
            continue
        independent=pitch
        if artifact.string==pitch:
            independent=pitch[:artifact.start()]+" "+pitch[artifact.end():]
        feature=details.search(independent)
        has_independent_title=form.search(title)
        if feature and (has_independent_title or SUPPORT.search(pitch)):
            matches.append((rule,artifact.group(),feature.group()))
    if len(matches)!=1:
        return None,shared_risk.group() if shared_risk else None
    rule,item,feature=matches[0]
    risk=shared_risk
    if rule=="fixed_electronic_game":
        risk=risk or DIGITAL_RISK.search(combined)
    elif rule in {"physical_collectors_dice","physical_table_game_storage","physical_art_miniature_display"}:
        risk=risk or ACCESSORY_RISK.search(combined)
    return dict(row,rule="specific_"+rule,exact_offer=item,independent_context=feature,
                status="hold_possible_mixed_or_target_scope" if risk else "excluded_explicit_non_target_offer",
                hold_signal=risk.group() if risk else None), risk.group() if risk else None

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out",type=Path)
    parser.add_argument("frames",nargs="+",type=Path)
    args=parser.parse_args()
    verdicts,holds,risky={}, {}, {}
    total=Counter()
    for path in args.frames:
        for i,row in enumerate(map(json.loads,path.open()),1):
            total[str(path)]+=1
            r,risk=offer(row)
            key=row["native_id"]
            if risk:
                risky.setdefault(key,dict(input=str(path),line=i,reason=risk))
            if r:
                r["input_frame"],r["input_frame_row"]=str(path),i
                (holds if r["hold_signal"] else verdicts).setdefault(key,r)
    for k in verdicts.keys() & risky.keys():
        r=verdicts.pop(k)
        holds.setdefault(k,dict(r,status="hold_possible_mixed_or_target_scope",
                                hold_signal=risky[k]["reason"],alternate_risk_locator=risky[k]))
    groups=defaultdict(list)
    for k in sorted(verdicts):
        groups[verdicts[k]["rule"]].append(verdicts[k])
    for name,rows in [("specific-offer-raw.ndjson",verdicts),("specific-offer-holds.ndjson",holds)]:
        with (args.out/name).open("w") as out:
            for k in sorted(rows):
                print(json.dumps(rows[k],ensure_ascii=False),file=out)
    rng=random.Random(741141)
    audit={"input_counts":total,"positive_before_history":len(verdicts),"holds":len(holds),
           "groups":{k:{"count":len(v),"sample":rng.sample(v,min(45,len(v)))} for k,v in sorted(groups.items())}}
    (args.out/"specific-offer-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({k:v["count"] for k,v in audit["groups"].items()},indent=2))

if __name__=="__main__":
    main()
