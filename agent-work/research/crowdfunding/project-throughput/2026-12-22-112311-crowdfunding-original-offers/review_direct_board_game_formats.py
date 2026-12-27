"""Conservative Kickstarter judgments for directly described board products and physical accessories."""
import re
from review_genre_specific_deliverables import clean
from review_csv import MIXED_BUNDLE

def rx(s):
    return re.compile(s,re.I)

PROTECT = rx(r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|hex[ -]crawl|"
             r"wilderness exploration|sandbox|overland|world[ -]build\w*|"
             r"cartograph\w*|maps?|map[ -]?mak\w*|"
             r"campaign setting|regional|terrain generat\w*|"
             r"west[ -]marches|point[ -]?crawl|"
             r"atlas|gazetteer|choose your own adventure|gamebooks?|"
             r"scenario book|sourcebook|campaign guide|developer toolkit|"
             r"terrain tiles?|narrative campaign|world map|"
             r"role[ -]?playing game|tabletop (?:role[ -]?playing|rpg)|"
             r"adventure module|extravaganza of adventures|"
             r"modular gaming map|create (?:your )?(?:world|terrain|adventure)|"
             r"campaign tool|game master tools?|gm tools?)\b")
RPG = rx(r"\b(?:rpgs?|ttrpgs?|d\s*&\s*d|dungeons? (?:&|and) dragons?|"
         r"pathfinder|osr|ose|m[öo]rk borg|cairn|swn|knave|"
         r"dungeon master|role[ -]?play\w*|"
         r"gm screen|d20 system|adventure campaign)\b")
CLOSED_TYPE = rx(r"\b(?:board games?|card games?|party games?|family games?|"
                 r"strategy games?|deck[ -]builders?|dexterity games?|"
                 r"table games?|push[ -]your[ -]luck games?|"
                 r"tabletop (?:board|card) games?|word games?|trivia games?|"
                 r"competitive games?|cooperative card games?|"
                 r"miniat(?:ures?)?[ -]agnostic skirmish games?)\b")
PLAY = rx(r"\b(?:set collection|trick[ -]taking|tile[ -]placement|"
          r"worker[ -]placement|resource (?:management|gathering)|"
          r"card draft\w*|deck[ -]build\w*|roll[ -]and[ -]write|"
          r"action selection|hidden bidding|reveal(?:ing)? cards|"
          r"score (?:the |most |more |victory |bonus )?points|"
          r"collect(?:ing)? (?:sets|the most cards)|"
          r"deck construction|play(?:ing)? cards from|player boards?|"
          r"multiplayer solitaire|standard card deck|"
          r"play(?:er)? elimination|"
          r"push[ -]your[ -]luck|cooperative deduction|"
          r"word association|flick(?:ing)? (?:discs?|tiles?|pieces?|cubes?)|"
          r"flip(?:ping)? (?:cards|tiles)|"
          r"roll (?:the supplied|the included|these|five|a six-sided) dice|"
          r"victory points?|fast[ -]paced (?:rounds?|turns?)|"
          r"win rounds?|win the round|family trivia|recall trivia|"
          r"track points|shuffle the deck|head[ -]to[ -]head (?:play|competition)|"
          r"party game where you|board game where you|"
          r"choose the correct answer|answer (?:a|the|multiple[- ]choice|trivia) questions?\b)")
PLAY_MINORS=rx(r"\b(?:[1-9](?:\s*[-–]\s*\d{1,2})?[ -]players?|"
               r"players? ages \d+|played in \d+ minutes|"
               r"plays in \d+ minutes|(?:\d+[- ]minute)(?:s)?|"
               r"\d+\s*(?:to|[-–])\s*\d+\s*minutes?|"
               r"takes \d+ minutes|2[ -]player|playing time)\b")
DICE=rx(r"\b(?:polyhedral dice|d20 dice|d6 dice|dice sets?|"
        r"hand[ -]poured dice|hand[ -]crafted dice|dice trays?|dice bags?|"
        r"dice towers?|dice vault|dice boxes?|rolling trays?|dice pendants?|"
        r"precision dice|resin dice|metal dice|"
        r"custom dice|liquid[ -]core dice|sets? of (?:seven|7) dice)\b")
CRAFT=rx(r"\b(?:resin|wood(?:en)?|metal|acrylic|stone|round edges|"
         r"sharp edges|polish\w*|engrave\w*|inlay|hand[ -]poured|"
         r"alumin(?:ium|um)|machined|glass|gemstone|marbled|"
         r"leather|velvet|set of (?:seven|7)|four dice|dice rolls|"
         r"silicone|moulds?|molds?|hand[ -]cast|craft\w*|"
         r"epoxy|colors?|colours?|"
         r"hand[ -]made|liquid[ -]core|rolling|roll (?:the|your) dice)\b")
MINIATURES=rx(r"\b(?:miniatures?|sculpt(?:ures?|ed)?|statuettes?|busts?|"
              r"figurines?|model kits?|display models?|props?)\b")
MINI_CONCRETE=rx(r"\b(?:[2-9][0-9][ -]?mm|1\s*[:/]\s*(?:24|32|35|48|56|72|100)|"
                 r"STLs?|pre[ -]?supported|print(?:ed|able|ing)? in resin|"
                 r"resin casting|sculpted in|for (?:painting|collecting)|"
                 r"3d[ -]print\w*|collectors?|display bases?|hand[ -]cast|"
                 r"scale models?|premium resin|"
                 r"painting miniatures|paint and assemble)\b")
MINI_HOLD=rx(r"\b(?:rulebook|core rules|campaign book|levels?|"
             r"adventure map|"
             r"standalone game|own rules|skirmish (?:rules|game system)|"
             r"player sheet|ancient ruins kit)\b")

def distinct(pattern, a, b):
    return any(a.end() <= m.start() or m.end() <= a.start() for m in pattern.finditer(b))

def exclusion(title, pitch, category):
    title,pitch=clean(title),clean(pitch)
    t=title+" "+pitch
    if len(pitch)<24 or not category or PROTECT.search(t) or MIXED_BUNDLE.search(t):
        return None,None
    if category.startswith(("games/","design/toys","art/sculpture","crafts/","art/digital art")):
        d0=DICE.search(pitch)
        d1=DICE.search(title)
        material=CRAFT.search(pitch)
        if (d0 or d1) and material and not MINI_HOLD.search(t):
            d=d0 or d1
            if (d0 and distinct(CRAFT,d0,pitch)) or (d1 and DICE.search(pitch)):
                return "E:specified_dice_accessory_material",f"{d.group()} | {material.group()}"
        p0=MINIATURES.search(pitch)
        m=MINI_CONCRETE.search(pitch)
        if p0 and m and distinct(MINI_CONCRETE,p0,pitch) and not MINI_HOLD.search(t):
            if not rx(r"\b(?:complete (?:game|rpg)|comes with (?:a |an )?adventure|"
                      r"for your campaign (?:including|with) maps?)\b").search(t):
                return "E:specified_stl_or_miniature_model",f"{p0.group()} | {m.group()}"
    if category.startswith("games/") and not RPG.search(t):
        if game:=CLOSED_TYPE.search(pitch):
            if (mechanic:=PLAY.search(pitch)) and distinct(PLAY,game,pitch):
                return "E:fixed_board_or_card_mechanics",f"{game.group()} | {mechanic.group()}"
            if (play:=PLAY_MINORS.search(pitch)) and (mechanic:=PLAY.search(title)):
                return "E:fixed_board_or_card_mechanics",f"{game.group()} | {play.group()} | {mechanic.group()} (title)"
            if re.search(r"\b(?:trivia|dexterity|word|party|"
                         r"deck[ -]builders?|family)\b",game.group(),re.I):
                if (b:=PLAY_MINORS.search(pitch)) and distinct(PLAY_MINORS,game,pitch):
                    return "E:fixed_match_duration_or_player_count",f"{game.group()} | {b.group()}"
    return None,None
