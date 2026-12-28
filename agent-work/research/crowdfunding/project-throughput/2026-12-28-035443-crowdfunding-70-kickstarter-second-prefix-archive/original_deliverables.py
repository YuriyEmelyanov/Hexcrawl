"""Recognize original funded formats using offer and independent completion details."""
import re
import unicodedata


def pattern(expression):
    return re.compile(r"\b(?:"+expression+r")\b",re.I)


HOLD=pattern(
    r"hexcrawls?|hex[ -]?(?:map|grid|tiles?|es)|hexa?gons?|hexagonal|"
    r"world maps?|overland|wilderness travel|cartograph\w*|"
    r"map[ -]?maker\w*|battlemaps?|map generator\w*|map editor\w*|"
    r"regional maps?|setting guides?|world[ -]?building|game masters?|"
    r"role[ -]?playing games?|rpgs?|ttrpgs?|dungeon\w*|"
    r"table[ -]?top|board[ -]?games?|gamebooks?|dice games?|"
    r"miniatures?|encounter tables?|campaign settings?|adventure modules?|"
    r"rules (?:for|supplement)|kickstarter relaunch|new campaign for the same|"
    r"choose your own adventure|jeu[x]? de r[oô]le|rollenspiel|juegos? de rol|"
    r"game[ -]?creation|game (?:creator|authoring|editor|builder)|"
    r"create (?:your own|custom|new) (?:maps?|levels?|games?|worlds?)|"
    r"build (?:your own|custom) (?:maps?|levels?|worlds?)|"
    r"(?:map|level|world) (?:editors?|creation toolkit|builders?)"
)

FAMILIES = (
    ("single_fixed_short_or_feature_production",
     r"short (?:documentary|film)|feature.length (?:film|documentary)|"
     r"documentary (?:film|series|about|that)|independent (?:film|documentary)|"
     r"a (?:horror|comedy|animated|narrative|science fiction|experimental) (?:feature|film)|"
     r"screening of (?:our|my|the) (?:short|feature|documentary)",
     r"principal photography|post[ -]?production|cinematograph\w*|film festivals?|"
     r"film the (?:rest|scene|interviews)|screening|cast and crew|crew and cast|camera rental|"
     r"sound mix|color correction|editing costs?|dvd|film premiere|film shoot"),
    ("recorded_release_for_listeners",
     r"(?:recording|record|release|recorded|pressing) (?:my |our |a |an |this |the )?"
     r"(?:first |second |debut |new |original |full.length |studio )?(?:albums?|eps?|records?|singles?)|"
     r"debut (?:album|ep|record)|musical (?:album|recording)|recording (?:of |a )?(?:new |live )?(?:songs?|compositions?|cantatas?)|"
     r"acoustic (?:ep|album)|concert recording",
     r"recording studio|studio time|mastering|sound engineering|audio engineer|"
     r"music tracks?|instruments?|itunes|spotify|vinyl pressing|vinyl copy|"
     r"CD pressing|album artwork|album cover|digital download|vocal tracks?|producer fee|"
     r"studio costs?|studio engineer"),
    ("single_fixed_reading_edition",
     r"(?:childrens?|children.s) (?:picture )?books?|picture book for (?:children|kids)|"
     r"cookbooks?|self.help (?:books?|guide)|photography books?|art books?|"
     r"poetry (?:books?|collection)|books? of (?:poems|poetry|recipes|photographs|essays|short stories)|"
     r"print (?:the |our |my )?(?:first edition|book of|memoir|cookbook)|"
     r"publish (?:my|our|the) (?:debut |first |second |new )?(?:novel|memoir|cookbook|book of)",
     r"printed cop\w*|book signing|bookstore|publish\w+ (?:the |this |my |our )?(?:book|first|novel)|"
     r"copy of (?:the|my|our|this) (?:book|work|publication)|hard[ -]?(?:back|cover)|"
     r"paperback|photograph\w+ printed|editing fees|book printing|printing costs|illustrated (?:pages|book)|"
     r"children who read|reads? (?:the |this )?book"),
    ("comic_or_literary_issue",
     r"(?:a |an |our |my |the )?(?:comic book|graphic novel|literary magazine|poetry journal)(?:[ -]issue)?|"
     r"book of (?:cartoons|comics)|illustrated (?:autobiography|memoir)|(?:collection|anthology) of short stories",
     r"comic (?:pages?|book|issues?)|issue (?:#?\d+|number)|inked pages|print (?:run|copies)|"
     r"back issue|magazine copies|subscription|lettering|signed cop\w*|"
     r"bound cop\w*|(?:matte|glossy) cover|digital edition|print edition|proofreading"),
    ("live_performance_at_venue",
     r"live (?:theatre|theater|dance|musical|performance|concert)|"
     r"new play by [a-z]+|(?:one|two|three)[ -]act play|theatrical production|"
     r"stage (?:play|production|musical)|(?:theatre|theater|dance|musical) festival",
     r"curtain|costumes?|on[ -]stage|theat[re]+ (?:rental|venue|company|tickets)|"
     r"rehears\w*|box office|opening night|(?:buy|receive) (?:a |two )?tickets?|"
     r"actors? and|pay the actors|at the theatre|at the theater"),
    ("gallery_exhibit_or_site_specific_art",
     r"(?:photography|painting|public art|museum|gallery) (?:exhibit\w*|show)|"
     r"gallery (?:exhibit\w*|installation)|public mural|painted mural|art installations?|"
     r"public (?:art|sculpture) project|art car (?:for|at) burning man",
     r"gallery space|opening reception|framing|installation costs?|"
     r"gallery rental|hang (?:the work|prints)|canvas|painted (?:wall|mural)|"
     r"paint and supplies|installation site|opening dates?|art venue|"
     r"viewing at|exhibit in|displayed at"),
    ("specified_kitchen_or_edible_product",
     r"food trucks?|coffee (?:roast\w*|beans|shop)|cookery workshops?|microbrewery|"
     r"artisan bakery|chocolate bars?|ice cream (?:shop|truck)|hot sauce|"
     r"bottled (?:sauce|olive oil)|vegan (?:bakery|cookies|ice cream)|"
     r"commercial kitchen|fermentation starter|artisan (?:bread|cheese)",
     r"commercial[ -]grade|oven|kitchen equipment|baked|flavo[u]?rs?"
     r"|chocolate beans?|roast\w*|serv\w+ food|pastries|"
     r"breakfast|gallon|sauce bottles|wholesale|"
     r"ingredients|brew(?:er|ing|ery)|food license|kitchen rental|farmer.s market"),
    ("manufactured_phone_or_audio_hardware",
     r"protective (?:case|cover) for (?:iphone|ipad|phones?)|iphone (?:cases?|charger|bike mount)|"
     r"phone (?:bike mount|charging dock|case|holder|stand)|portable phone chargers?|"
     r"headphone stands?|wireless earbuds?|leather camera strap|camera lenses?|"
     r"guitar (?:pickups?|pedals?|effects pedals)|USB (?:charging|charger|hub)|"
     r"headphone amplifiers?",
     r"(?:milliamp|usb|lightning)\w*|char(?:ge|ging)\w*|"
     r"alumin(?:ium|um)|steel|polycarbonate|resistant|rugged|"
     r"screw|brackets?|handlebar|mounting|machined|"
     r"prot\w+ case|replaceable|charging cable|hard plastics?|shock absorb\w*"),
    ("clothing_with_materials_or_sizing",
     r"(?:merino|alpaca) wool (?:socks?|shirts?|sweaters?)|"
     r"(?:graphic|organic cotton) tees?|wool (?:hoodies?|mittens?)|"
     r"running (?:socks?|shoes?|shorts?)|sustainable swimwear|recycled cotton shirts?|"
     r"women.s (?:activewear|sports bras?|wedding dresses?)|"
     r"tailored (?:jeans|jackets?)|rain (?:jackets?|coats?)|thermal (?:jackets?|leggings)",
     r"sew\w+|fabric|cotton|fibers?|crochet\w*|merino wool|"
     r"sizing|size chart|size range|washable|fibres?|"
     r"hemb\w*|button\w*|waistband|waterproof|breathable|machine wash|"
     r"moisture[ -]wick\w*|manufactured|knitted"),
    ("specific_premises_construction_or_repair",
     r"(?:build|repair|restore|renovate|develop|opening) (?:a |an |the |our |my |this )?"
     r"(?:local |community |new |historic |old |public )?(?:coffeehouse|public observatory|"
     r"physical community center|kitchen|restaurant|skate park|skatepark|rehearsal space|"
     r"schoolhouse|historic (?:theat[re]+|building)|public garden)",
     r"equipment|lease\w*|renovat\w*|building site|building materials?|"
     r"public space|contractors?|staff|building permits?|electrical|"
     r"plumbing|roofs?|accessible entrance|kitchen fixtures?|telescope|"
     r"stock of materials|renovation costs?|architect|location"),
    ("specified_printed_objects_or_jewelry",
     r"die.cut (?:vinyl )?stickers?|embroidered patches?|sticker sheets?|"
     r"washi tapes?|enamel \w* ?pins?|embroidery hoops?|"
     r"acrylic charms?|wooden (?:jewellery|jewelry)|"
     r"sterling silver (?:necklaces?|rings?|pendants?)|"
     r"framed photographic prints?|decorative (?:wall |paper )?posters?",
     r"(?:glitter|gold|copper|wood|copper plated|hard enamel|soft enamel)|"
     r"adhesiv\w*|backing|overlay|metal cast|printing|signed prints?|"
     r"backstamp|matte finish|glossy finish|wirework|setting|"
     r"per (?:pin|sticker|poster)|(?:pack|sheet|set) of"),
    ("non_game_software_and_specific_function",
     r"RSS (?:reader|aggregator)|news (?:reader|aggregator)|"
     r"email (?:client|organizer|filtering)|recipe app|bike theft app|"
     r"document scanner app|photo (?:editing|backup) app|"
     r"language (?:translation|learning) app|time tracking app|expense tracking app",
     r"(?:iphone|android|ios|windows|macos|app store|google play|desktop|browser)|"
     r"import your feeds|pull articles|track (?:time|expenses)|"
     r"scan (?:receipts|documents)|manage feeds|storing (?:expenses|files)|"
     r"sort(?:s|ing)? (?:the |your )?(?:email|articles)|filter (?:messages|articles)"),
    ("video_game_platform_and_mechanics",
     r"(?:arcade|retro[ -]style|3d|2d|side[ -]scrolling) (?:platformer|shmup|shoot.em.up)|"
     r"(?:video|computer|console|mobile) (?:arcade |puzzle |pinball )?game|"
     r"digit(?:al|ize) pinball (?:game|table)|"
     r"multiplayer online pinball|video pinball",
     r"steam|itch\.io|xbox|playstation|nintendo|apple app store|"
     r"app store|google play|windows pc|game consoles?|android|"
     r"macos|pixel graphics|video[ -]game controller|"
     r"sprites?|touch controls?|screen controls?|game engines?"),
)
RULES=[(label,pattern(offer),pattern(evidence)) for label,offer,evidence in FAMILIES]
FUNDING=pattern(
    r"(?:my |our |this )?kickstarter (?:campaign|project)|help us (?:finish|make|build|fund|record|publish)|"
    r"funding (?:goal|will|goes|for|to|is)|"
    r"(?:pledge|back) (?:for|this|us|\$)|backers? (?:will|receive|get)|"
    r"(?:raise|raised|raising) (?:money|funds|for)|"
    r"fund(?:ed|ing) by|funds? (?:raised|will go|will be|are for)|"
    r"reward tiers?|cost (?:of|for)|budget|help make"
)


def clean(text):
    return " ".join(unicodedata.normalize("NFKC",text or "").replace("’","'").split())


def excerpt(mark,num=7):
    text=mark.string
    return " ".join(text[:mark.start()].split()[-num:]+mark.group().split()+text[mark.end():].split()[:num])


def direct_creator_verdict(row):
    title,pitch,story=map(clean,(row["title"],row["blurb"],row["story"]))
    rewards=" ".join(map(clean,row["rewards"]))
    intro=" ".join((title,pitch,story[:900]))
    source=story+" "+rewards
    if len(story)<155 or HOLD.search(intro+" "+source) or not(rewards or FUNDING.search(source)):
        return None
    proposed=[]
    for label,offer,proof in RULES:
        brief=title+" "+pitch
        if label in {"specified_kitchen_or_edible_product","gallery_exhibit_or_site_specific_art",
                     "video_game_platform_and_mechanics","specific_premises_construction_or_repair"}:
            main=offer.search(brief)
        else:
            main=offer.search(intro)
        if not main:
            continue
        detail=next((m for m in proof.finditer(source) if m.group().casefold() not in main.group().casefold()),None)
        if detail:
            proposed.append((label,main,detail))
    if len(proposed)!=1:
        return None
    rule,main,detail=proposed[0]
    safe={k:v for k,v in row.items() if k not in {"blurb","story","rewards"}}
    return {**safe,"status":"excluded_verified_original_funded_offer","rule":"archived_creator_"+rule,
            "offer_evidence":excerpt(main,4),"reward_evidence":excerpt(detail,5)}
