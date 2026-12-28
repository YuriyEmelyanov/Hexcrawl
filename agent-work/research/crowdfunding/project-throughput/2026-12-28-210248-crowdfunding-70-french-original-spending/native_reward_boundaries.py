"""Resolve a creator's narrowly specified funded format from the pitch and exact pledge."""
import re
from fixed_physical_scope import normal,rx
from archived_funding_formats import TABLETOP


ADDITIONAL_HOLD=rx(
    r"rpgmaker|dungeon[ -]?crawl\w*|hex[ -]?(?:overworld|explor\w*|based)|"
    r"make (?:your|a) (?:new |custom )?(?:world|map|tile set)|"
    r"role[ -]?playing (?:tabletop|scenarios?|modules?)|"
    r"ready.to.play (?:scenario|adventure)|custom rule[ -]?book|setting book|"
    r"alternate tabletop|boardgame|jeu de r[oô]le|juegos? de rol|rollenspiel|"
    r"new gaming system|mixed reality (?:tabletop|game mat)|"
    r"physical (?:role.playing|roleplaying)|de table|playmat|adventure zine"
)
MIXED=rx(r"plus (?:our |a |the )?(?:board )?game(?:\b|\s)|"
         r"(?:book|film) and (?:a |the |our )?(?:new )?game|"
         r"includes (?:a |our |the )?(?:complete )?(?:tabletop |board )?game")
AFFIRM=rx(r"get|includes?|receive|you.ll|you.ll be (?:sent|given)|we.ll send|"
          r"we will send|we will ship|choose (?:your|from)|signed|download|copy|copies|"
          r"physical|exclusive|your very own|delivered|shipping|we.send|\d+\s?x")
SIMILE=rx(r"inspired by|as seen in|such as|(?:just )?like|e\.g\.|for example|in exchange for")
CONDITIONAL=rx(r"if (?:we|you|the campaign) (?:reach|hit|manage|fund|make it)|"
               r"potential (?:extra|addition)|stretch goal|maybe|if applicable")
NONTARGET=(
    ("same_reading_format_in_launch_offer_and_pledge",
     r"novel|novella|graphic novel|manga(?: book| volume)?|"
     r"comic book|book of poems|poetry book|cookbook|memoir|"
     r"illustrated picture book|trade paperback|photography book",
     r"physical cop(?:y|ies)|printed cop(?:y|ies)|paperback|hardcover|ebook|"
     r"(?:the|our|my|a) book|digital (?:issue|chapter)\b|(?:ebook|e.book|epub|mobi)\b|"
     r"signed (?:editions?|cop(?:y|ies))|\d+ pages"),
    ("same_screen_format_in_launch_offer_and_pledge",
     r"short film|feature film|documentary|animated film|web series|"
     r"film about|film (?:festival screening|series)",
     r"streaming (?:link|password|access)|(?:premiere|film|festival) screening|"
     r"(?:dvd|blu.ray|download|digital cop(?:y|ies)) of (?:the|our|this|my) (?:finished )?(?:film|documentary|episode)|"
     r"your name in (?:the|our) (?:film|end credits)"),
    ("recorded_album_with_carrier_in_creator_pledge",
     r"new album|debut album|studio album|full.length album|album recording|"
     r"vinyl pressing|vinyl reissue|live album|new ep|debut ep|music album",
     r"vinyl|compact disc|(?:signed|physical) cd|cd (?:copy|album)|"
     r"download of (?:the|our|this|my) (?:album|ep)|digital (?:album|ep)|digital download"),
    ("creator_civic_or_arts_activity_with_admission",
     r"art exhibition|solo exhibition|photography exhibition|"
     r"gallery show|theatre production|theatrical production|"
     r"dance (?:festival|performance)|puppet show|short film festival|"
     r"weekend workshop|dance workshop|lecture series",
     r"(?:admission|tickets?|invitation) (?:to|for)|opening (?:night|reception)|"
     r"a seat at|reserved seat|class (?:registration|admission)|"
     r"(?:seats?|tickets?) for (?:you|two|one|\d+)|detailed event programme"),
    ("standard_playing_card_deck_printing",
     r"bicycle playing cards?|standard (?:deck|playing cards)|52.card (?:deck|pack)|"
     r"(?:poker|bridge).sized (?:deck|playing cards)",
     r"(?:one|two|three|\d+) (?:unopened |sealed |bicycle )?decks? of (?:our |the )?(?:bicycle |playing |custom |standard )?(?:playing )?cards|"
     r"(?:deck|cards) (?:printed|manufactured|shipped)|"
     r"one deck of [a-z]+|(?:sealed|unopened) (?:bicycle |playing.card )?decks?"),
)
MEDIA=tuple((label,rx(form),rx(spec)) for label,form,spec in NONTARGET)
PHYSICAL=(
    ("headphone_or_speaker_hardware",r"(?:wireless|bluetooth|portable|bone.conduction) (?:speakers?|headphones?|earbuds?)|"
     r"sound system|(?:iphone|airpods?) (?:headphone|ear tips?)|(?:tube|phono) preamp\w*"),
    ("vegetable_cultivation_hardware",r"(?:potato|strawberry|vegetable|garden) (?:tower|planter|growing kit)|"
     r"indoor (?:planter|grow box|composter)|hydroponic (?:planter|garden|rack)|seed starter kit"),
    ("specific_purpose_wearable",r"beekeep\w* (?:suits?|jackets?|veils?)|"
     r"(?:cycling|triathlon) (?:socks?|shoes?|jerseys?)|"
     r"(?:running|hiking|waterproof) (?:shoes?|boots?|socks?)|"
     r"medical scrubs|swimsuits?|(?:compression|protective) (?:socks?|leggings?|gloves?)"),
    ("photo_video_apparatus",r"time.lapse (?:controllers?|hardware|devices?)|"
     r"camera (?:slider|gimbal|mount|tripod|motion controller|filter|stabilizer)|"
     r"motorized (?:camera|tripod) heads?|camera panning (?:device|controller)"),
    ("drink_or_kitchen_apparatus",r"wine corkscrews?|corkscrews?|cocktail glasses?|"
     r"cocktail (?:shaker|layering kit)|coffee (?:grinder|dripper|brewer)|"
     r"cutting boards?|portable blenders?|pizza ovens?|picnic cooler|thermos bottles?"),
    ("fixed_home_household_item",r"(?:adjustable|folding|standing) (?:desk|stool|chair|workbench)|"
     r"(?:wooden|portable|folding) (?:stool|display stand)|"
     r"(?:solar|led|bedside) (?:lamp|lantern|night light)|door stopper|desk lights?"),
    ("specific_consumer_device_accessory",r"(?:usb|phone|airpods|iphone|ipad|tablet|camera) (?:cases?|docks?|stands?|chargers?|power banks?)|"
     r"(?:switch|nintendo switch) docks?|(?:car|bicycle|bike) phone mounts?"),
    ("real_world_transport_or_sports_gear",r"(?:paddle board|kayak|surfboard) (?:pump|fin|rack)|"
     r"(?:bicycle|bike) (?:pumps?|lights?|pedals?|helmets?|racks?|brakes?)|"
     r"tennis racquets?|golf tees?|golf gloves?|frisbee disc holders?|skateboard trucks?"),
    ("tangible_camera_or_phone_mounting_equipment",r"rail system(?: for (?:dslr|video camera))?|dslr shoulder rig|"
     r"foam (?:smartphone|iphone) stands?|camera support rigs?|camera (?:rig|stabilizer)|"
     r"adjustable camera (?:platforms?|stands?)|phone keyboards?"),
    ("real_world_premises_food_product",r"cupcakes?|pastry boxes?|home.roasted coffee beans?|"
     r"one pound coffee bags?|portable coffee carts?|small.batch marmalade|ice cream scoops?|"
     r"artisan chocolates?|bottled hot sauce|vegan bakery boxes?|boxes of macarons?"),
    ("fixed_made_to_order_accessory",r"polymer clay (?:jewellery|jewelry)|"
     r"dichroic glass (?:jewelry|necklaces?|pendants?)|"
     r"ceramic gravy boats?|sterling silver (?:necklaces?|rings?|pendants?)|"
     r"raspberry pi (?:cases?|enclosures?)|iphone (?:cases?|enclosur\w*)|"
     r"wooden (?:jewellery|jewelry|necklaces?|pendants?)|handmade (?:purses?|wallets?|tote bags?)"),
)
HARDWARE=tuple((label,rx(form)) for label,form in PHYSICAL)
ASSET_HOLD=rx(r"(?:soundtrack|music|score) (?:of|for|from) (?:our |the |this |a )?(?:board |new )?(?:video )?game")
SUPPORT=rx(r"(?:ships?|shipping|ships worldwide|receive|get|includes?|engraved|"
           r"your own|comes with|physical|retail|your choice|finish|"
           r"cotton|wireless|threaded|rechargeable|stainless steel|led|"
           r"adjustable|designed for|set of \d+|lightweight|waterproof|"
           r"packing|includes|fabric|strap|leather)")
DIGITAL_FORMAT=rx(r"video games?|computer games?|pc games?|(?:2d|3d) platformers?|"
                  r"(?:sci.fi|space) shooters?|point.and.click|voxel (?:sandbox|world)|"
                  r"puzzle platformers?|metroidvania|turn.based j?rpg|"
                  r"(?:rogue.lite|rogue.like) (?:rpg|game)|pixel.art (?:platformer|rpg)|"
                  r"(?:pc|windows|steam|nintendo switch|xbox|macos) (?:game|version|demo)")
DIGITAL_ENTITLEMENT=rx(r"steam|gog\.com|app store|google play|nintendo switch|playstation|xbox|pc version|"
                       r"windows|macos|windows pc|digital pc")
DIGITAL_ACCESS=rx(r"(?:game|steam|gog|digital|activation|download) (?:key|code|download|cop(?:y|ies))|"
                  r"(?:a |the )?(?:digital|game|final) cop(?:y|ies) (?:of|for|on)|"
                  r"(?:playable|closed|early) (?:alpha|beta|demo)|steam key|steam copy")

def crop(match):
    return match.string[max(0,match.start()-24):match.end()+34]

def classify(row):
    title,pitch,story = (normal(row[key]) for key in ("title","blurb","story"))
    opening=title+" "+pitch+" "+story[:450]
    reward_lines = [normal(value) for value in row["rewards"] if len(value)>=24]
    if not reward_lines:
        return None
    content=" ".join((opening,story,*reward_lines))
    if TABLETOP.search(content) or ADDITIONAL_HOLD.search(content) or MIXED.search(content):
        return None
    evaluated = {}
    def direct(item,row_text):
        pos=item.search(row_text)
        if pos and not SIMILE.search(row_text[max(0,pos.start()-42):pos.start()]):
            return pos
    for key,item,detail in MEDIA:
        if key.startswith("recorded_album") and ASSET_HOLD.search(content):
            continue
        if key.startswith("same_reading") and DIGITAL_FORMAT.search(opening):
            continue
        start=direct(item,opening)
        if not start:
            continue
        for line in reward_lines:
            witness=detail.search(line)
            if witness and AFFIRM.search(line) and not CONDITIONAL.search(line):
                evaluated[key]=[crop(start),crop(witness)]
                break
    for key,item in HARDWARE:
        start=direct(item,opening)
        if not start:
            continue
        for line in reward_lines:
            witness=direct(item,line)
            if witness and SUPPORT.search(line) and not CONDITIONAL.search(line):
                evaluated[key]=[crop(start),crop(witness)]
                break
    if start := direct(DIGITAL_FORMAT,opening):
        for line in reward_lines:
            entitlement=DIGITAL_ENTITLEMENT.search(line)
            delivery=DIGITAL_ACCESS.search(line)
            if entitlement and delivery and not CONDITIONAL.search(line):
                evaluated["named_digital_game_in_original_pledge"]=[crop(start),crop(entitlement),crop(delivery)]
                break
    if len(evaluated)!=1:
        return None
    return next(iter(evaluated.items()))

def wanted_decision(row):
    match=classify(row)
    if not match:
        return None
    rule,witnesses=match
    fields={k:v for k,v in row.items() if k not in {"blurb","story","rewards"}}
    return dict(fields,status="excluded_explicit_original_pledged_format",rule=rule,
                offer_evidence=witnesses[0],reward_evidence=" | ".join(witnesses[1:]))
