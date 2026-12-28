"""Recognize narrow physical offers without treating genre or compatibility as coverage."""
import re
import unicodedata

def normal(value):
    return " ".join(unicodedata.normalize("NFKC", value or "")
                    .replace("’","'").replace("–","-").replace("—","-").split())

def rx(text):
    return re.compile(r"\b(?:"+text+r")\b",re.I)

SCOPE=rx(
    r"hexcrawl\w*|hex[ -]?(?:map|grid|tiles?|es)|hexa?gon\w*|"
    r"crawl|wilderness|overland|atlas|map(?:s|maker|ping|making)?|cartograph\w*|"
    r"terrain(?:\s+(?:builder|kit|tiles?|generation))?|"
    r"world[ -]?build\w*|campaign (?:setting|rules|guide|world|book|map)|"
    r"(?:ready.to.play|playable) (?:adventure|scenario|campaign|module)|"
    r"adventure(?:s|\s+(?:module|book|guide|paths?|system))?|"
    r"role[ -]?playing (?:game|system|rulebook)|"
    r"character sheets?|encounter\w*|one[ -]shot\w*|pdf rules?|d&d campaigns?|tabletop campaigns?|sourcebooks?|"
    r"game[ -]?master\s+(?:toolkit|tools?|screen|guide)|"
    r"(?:rules|rulebook|guide) (?:for|to|of)|starter\s+(?:rules|campaign)|"
    r"core rules?|rulebooks?|starter campaign|starter scenario|encounter tables?|"
    r"create (?:your own|custom|new) (?:world|terrain|adventure|game|region)|"
    r"r[eè]gles\s+(?:de|du)\s+jeu|cartes? hexagonales?|maps? included|"
    r"(?:world|regional|setting)\s+(?:generator|map)|zine\w*|gamebooks?|"
    r"standalone\s+(?:game|rpg)|token maps?|tile[ -]?sets?|"
    r"packaged with|plus (?:(?:our|the|an?|one) )?(?:game|book|adventure|expansion)|"
    r"also (?:includes|comes with|features).{0,26}(?:game|campaign|map|book|adventure)|"
    r"(?:includes|contains|with) (?:an?|the) (?:adventure|campaign|guide|game)|"
    r"relaunch\w*|previous (?:campaign|crowdfunding)|second crowdfunding campaign"
)
MIXED=rx(r"(?:full|entire|all) (?:catalogue|catalog|collection|library)|"
         r"one stop shop|everything you need|and (?:much|so much) more|"
         r"(?:voxel|virtual) (?:tabletop|world)|gaming kit|digital tools for")

RULES=(
    ("physical_dice_container",
     r"dice (?:bags?|trays?|towers?|vaults?|boxes?|cases?|holders?)|"
     r"rolling trays? for dice|dice (?:rolling|storage) trays?",
     r"leather|wooden|hardwood|walnut|oak|acrylic|resin|magnet\w*|"
     r"felt[ -]lined|leatherette|drawstrings?|fleece|fold(?:s|able)|engraved|"
     r"carved|lined|padding|slots?|storage|holds (?:your|a|\d+)|roll your dice"),
    ("physical_dice_sets",
     r"sets? of (?:seven|7) (?:polyhedral )?dice|polyhedral dice|sets? of dice|"
     r"dice sets?|sharp[ -]edge(?:d)? dice|hand[ -]poured dice|liquid[ -]core dice",
     r"d20|d4|d6|d10|d12|gemstone|glass|resin|silicone|"
     r"machined|metal[ -]cast|metallic|metal dice|sharp edges?|hand[ -]poured|"
     r"glow[ -]in[ -]the[ -]dark|glitter|dice moulds?|epoxy|inked|coll?o[u]?rs?|"
     r"numbers on (?:the|each)|engraved|rounded edges?|gem[ -]inlays?"),
    ("sole_collectible_or_paintable_figure_offer",
     r"miniatures?|figurines?|resin busts?|paintable busts?|"
     r"statues?|scale figures?|model figures?|figure sculpts?",
     r"(?:\d{2,3}\s?mm|\d{2,3}\s?cm)(?:\s+scale)?|3D[ -]print\w*|"
     r"pre[ -]supported|STL(?:\s+files?)?|ZBrush|resin (?:casts?|prints?|kits?)|"
     r"hand[ -]sculpted|collectible sculptures?|to (?:print|paint|display) (?:at home|on your own|yourself)|"
     r"unpainted|prepainted|physical resin|PVC figures?"),
    ("conventional_printed_playing_deck",
     r"poker(?:[ -]size)? (?:deck|playing cards)|standard (?:deck|playing cards)|"
     r"(?:52|54)[ -]card (?:deck|pack)|playing[ -]card decks?|deck of playing cards",
     r"52(?:[ -]card|\s+playing cards?)|54(?:[ -]card|\s+playing cards?)|"
     r"four suits?|hearts? and diamonds?|spades? and clubs?|"
     r"court cards?|jokers?|paper stock|card stock|USPCC|United States Playing Card Company|"
     r"playing[ -]card company|poker[ -]sized|cardistry|magic tricks?"),
    ("finished_physical_jigsaw_puzzle",
     r"jigsaws?|jigsaw puzzles?|(?:500|750|1000|1500|2000)[ -]piece puzzles?",
     r"500[ -]piece|750[ -]piece|1[ ,]?000[ -]piece|1[ ,]?500[ -]piece|"
     r"2[ ,]?000[ -]piece|wooden puzzle|cardboard pieces?|puzzl\w* pieces?|"
     r"completed (?:dimensions|size)|pieces? to assemble|pieces fit|"
     r"assemble (?:the|your|this)|laser cut"),
    ("traditional_chess_equipment",
     r"chess sets?|chess boards?|chess pieces?|chess clocks?|chess computer",
     r"chess boards?|chess pieces?|32 pieces?|64 squares?|"
     r"kings? and queens?|pawns?|standard chess|tournament chess|weighted pieces?|"
     r"hand carved|resin chess|wooden chess|magnetic chess"),
    ("physical_minis_painting_supply",
     r"miniature (?:painting stands?|paint racks?|paint handles?)|"
     r"painting handles?|miniature painting grips?|brush racks?|"
     r"wet palettes?|acrylic paints? for miniatures?",
     r"paint(?:ing)? brush\w*|paint pots?|slide\w* into|dropper bottles?|"
     r"clamp\w*|clamping|painting comfort|brush cleaners?|"
     r"grip|unpainted|airbrushe?s?|plastic|moisture|"
     r"magnet\w*|keeps? (?:your |the )?(?:paint|brushes|miniature)")
)
FAMILIES=[(label,rx(item),rx(proof)) for label,item,proof in RULES]

def classify(row):
    title,pitch=map(normal,(row.get("title"),row.get("pitch") or row.get("blurb")))
    if not title or len(pitch)<20:
        return None
    content=title+" "+pitch
    fast_terms=("dice","miniature","figurine","bust","chess","jigsaw","piece puzzle","card deck","deck of playing","poker","painting","paints","palette","brush")
    if not any(term in content.casefold() for term in fast_terms):
        return None
    secondary=[normal(e) for e in row.get("alternate_offer_texts",[]) if isinstance(e,str)]
    profile=normal(row.get("profile_blurb"))
    reward=normal(" ".join(row.get("rewards",[])))
    story=normal(row.get("story"))
    full=" ".join((content,profile,*secondary,story,reward))
    if SCOPE.search(full) or MIXED.search(content):
        return None
    for label,item,proof in FAMILIES:
        offer=item.search(pitch)
        matches=[m for m in proof.finditer(pitch) if not offer or m.end()<=offer.start() or m.start()>=offer.end()]
        if offer and matches:
            witness=matches[0]
        elif not offer and (offer:=item.search(title)) and matches:
            parent=item.search(pitch)
            if not parent and not (label=="sole_collectible_or_paintable_figure_offer" and re.search(
                r"STLs?|pre[ -]supported|resin (?:casts?|prints?|kits?)",pitch,re.I)):
                continue
            witness=matches[0]
        else:
            continue
        return label,offer.group(),witness.group()
    return None
