"""Find campaign-specific evidence tying the main offer to a distinct nonregional delivery."""
from positive_scope_formats import norm, words

PROTECTED=words(
    r"rpg[s]?|role[ -]?play\w*|table[ -]?top|dungeons? (?:&|and) dragons?|dnd|d&d|"
    r"hex\w*|game.?master|wilderness exploration|world.?build\w*|point.?crawl|"
    r"map editor|maps? generator|maps? and rules|rulebook|campaign setting|"
    r"choose your own adventure|interactive (?:book|story|comic|film)|"
    r"miniatures?|playtest\w*|jeu[x]? (?:de r[oô]le|de plateau|de cartes)|juego[s]? de rol|rollenspiel|"
    r"relaunch\w*|second kickstarter|our previous (?:kickstarter|campaign)|"
    r"book.campaign bundle|campaign add.on|additional (?:game|setting|adventure module)"
)
DIGITAL_PLAY=words(
    r"video[ -]?games?|pc[ -]?games?|computer games?|"
    r"(?:2d|3d) (?:arcade |action |horror |survival |pixel |roguelike |open.world |puzzle )?(?:games?|platformers?|roguelikes?)|"
    r"action roguelike|co.op (?:shooter|platformer)|one.on.one fighter|"
    r"real.time strategy game|side.scroll\w* (?:\w+ ){0,2}(?:platformer|shooter)|"
    r"(?:mobile|pc|console) (?:adventure|puzzle|horror|shooter|platformer)|"
    r"run and gun|run.and.gun|\w+ (?:action.|arcade.)?(?:platformer|rhythm game)|"
    r"(?:online|multiplayer) (?:action |survival )?(?:shooter|platformer|sandbox game)"
)
COMPUTER=words(
    r"(?:early access )?steam keys?|steam (?:copy|code|download)|"
    r"game (?:on |for )(?:steam|windows|the pc|pc|mac|android|ios|xbox|switch|ps4|playstation)|"
    r"digital copy of (?:the |our )?(?:full )?game (?:for|on) (?:pc|windows|mac|steam)|"
    r"windows pc|itch\.io download|android apk"
)
PLEDGE=words(r"get|includes?|receive|grab|download|copy|pledge|keys?|early access|digital\s+edition|access to the game")
EXTRA_GAME=words(r"book and (?:the|a) game|board games?|card games?|game art book|game design manual|stl|sourcebook|terrain tiles?|quest book")
STORE_USE=(
    ("motor_vehicle_wipers",r"windshield wipers?|wiper blades?|vehicle windscreen",r"wiper blades?|windshield wipers?",r"refill\w*|steel frame|blades? for \d+ cars?|windshield"),
    ("exercise_station",r"fitness machines?|exercise workstation|bench ?press|elliptical|treadmill|workout bench",r"fitness machines?|workout bench|elliptical|treadmill|workstation|exercise station",r"bench ?press|weight lifting|attach to|adjustable|chair and elliptical|treadmill compatible|resistance"),
    ("physical_coworking_space",r"co.?working|shared workspaces?|coworking",r"day pass|studio membership|desk space|shared office",r"work at|dedicated desk|location for|one day of|studio space|office space|desk space"),
    ("sketch_roller_or_hardware",r"paper rolls?|paper dispensers?|sketch paper holders?",
     r"paper rolls?|roll of [\w -]{2,30}(?:paper|vellum)|paper dispensers?",
     r"inches of|choose the wood|your choice of wood|\d+[\"″]|walnut|oak|paper rolls?"),
)
PRODUCTS=[(name,words(obj),words(reward),words(detail)) for name,obj,reward,detail in STORE_USE]


def excluded(rule, lead, detail, reward):
    return {"rule":rule,"verdict":"excluded","scope_evidence":{
        "primary_offer":lead,"confirming_detail":detail,"pledge_locator_excerpt":" ".join(reward.split()[:23])}}


def use(row):
    pitch=norm(row["title"]+" "+row["blurb"])
    story=norm(row["story"])
    rewards=[norm(text) for text in row["rewards"] if text]
    scope=" ".join((pitch,story,*rewards))
    if PROTECTED.search(scope):
        return None
    if digital:=DIGITAL_PLAY.search(pitch):
        if not EXTRA_GAME.search(scope):
            matching=[(reward,m) for reward in rewards if PLEDGE.search(reward) and (m:=COMPUTER.search(reward))]
            if matching:
                reward,detail=matching[0]
                return excluded("original_published_offer_supplied_as_executable_video_game",digital.group(),detail.group(),reward)
    for name,obj,delivery,detail in PRODUCTS:
        lead=obj.search(pitch)
        if not lead or EXTRA_GAME.search(scope):
            continue
        matching=[(reward,m) for reward in rewards if delivery.search(reward) and (m:=detail.search(reward))]
        if not matching:
            continue
        reward,operation=matching[0]
        if len(matching)<2 and not obj.search(story):
            continue
        return excluded("original_specific_fulfilled_"+name,lead.group(),operation.group(),reward)
    return None
