"""Use original campaign bodies and pledges to resolve specified venue and equipment offers."""
import re
from review_genre_specific_deliverables import clean

def rx(x):
    return re.compile(x,re.I)

PROTECT = rx(r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|"
             r"role[ -]?play\w*|rpgs?|ttrpgs?|worldbuilding|cartograph\w*|"
             r"table[ -]top|board[ -]?games?|card[ -]?games?|"
             r"sandbox rpg|gamebook|interactive fiction|"
             r"l[aA][rR][pP]|live[ -]action role|battlemaps?|"
             r"dungeons? (?:&|and) dragons?|d\s*&\s*d|pathfinder|"
             r"create a campaign setting|adventure module|"
             r"plot[ -]building toolkit|terrain generator|"
             r"world map|map generator|virtual tabletop|game facilitation)\b")
SHOW = rx(r"\b(?:playwright\w*|theatre|theater|cabaret|pantomime|"
          r"scenograph\w*|actors?|acting company|"
          r"choreograph\w*|rehearsals?|cast and crew|stage (?:design|crew|play|management)|"
          r"a live show|ballet company|touring company|professional dancers|"
          r"live singing|opera company|music festival|fringe festival|"
          r"puppet show|storytelling festival|concert series|"
          r"concert orchestra|lighting tech|sound engineer)\b")
PAID_SHOW = rx(r"\b(?:seats? (?:for|at|in) (?:a|our|the)|"
               r"tickets? (?:for|to|at) (?:a|our|the|see)|"
               r"(?:one|two|three|four|[1-4]) (?:free |reserved |vip )?tickets?|"
               r"pair of tickets|tickets to opening night|"
               r"(?:complimentary|advance|admission|"
               r"VIP|performance|show|opening[ -]night) tickets?|"
               r"front[ -]row seat|reserved seating|"
               r"credits in (?:the|our) (?:program|programme)|"
               r"(?:invitation|invite) (?:to|for) (?:a |the |our )?(?:rehearsal|"
               r"dress rehearsal|opening night|backstage)|"
               r"your name in (?:our|the) (?:program|programme))\b")
SHOW_OFFER = rx(r"\b(?:our (?:show|performance|audience|cast|production|actors|"
                r"performance space|opening night)|"
                r"tickets to (?:the|our)|come (?:see|watch) (?:the|our|us)|"
                r"will perform|live on stage|put (?:on |together )?(?:the|this|our|a) (?:new )?"
                r"(?:show|production|play|musical|festival|concert)|"
                r"costs for (?:our |a |the )?(?:rehearsal|venue|theatre|"
                r"theater|production|set design)|"
                r"(?:help|raise funds?|fundrais\w*|seeking funding) (?:us )?"
                r"(?:bring|launch|fund|stage|support|pay for|put on) (?:the |our |a |an )?"
                r"(?:production|show|musical|concert|recital|festival|staging)|"
                r"hire (?:the |our |a )?(?:venue|actors|theatre|"
                r"theater|dancers|musicians|director)|"
                r"producing (?:a |our |the )?(?:stage play|short play|show|opera|dance performance)|"
                r"presents? (?:a |our |the )?(?:stage play|opera|dance show|"
                r"comedy show|theatre show))\b")
PHYSICAL = rx(r"\b(?:laser cutters?|laser engraving machines?|cutting guides?|"
              r"greenhouses?|raised garden beds?|portable (?:door locks?|fridges?|"
              r"coolers?|electric (?:heaters?|fans?))|garages? door (?:openers?|locks?|"
              r"sensors?|monitor\w*)|door locks?|aquarium controllers?|"
              r"aquarium pumps?|reef controllers?|modular aquarium|"
              r"(?:electric|travel|folding) (?:scooters?|snowboards?|skateboards?|"
              r"kayaks?|bicycles?|bikes?|camping chairs?|wheelchairs?|strollers?)|"
              r"child (?:seat|car seat|bike seat|stroller)|"
              r"child[ -]safe latches?|smart thermostats?|smoke detectors?|"
              r"(?:phone|smartphone|iPhone|tablet|iPad) "
              r"(?:cases?|holders?|mounts?|repair tool\w*|protectors?|"
              r"straps?|chargers?|charging docks?)|"
              r"headphone cases?|musical instruments?|guitar effects pedals?|"
              r"(?:effects|effect|fuzz|distortion|delay|overdrive) pedals?|"
              r"digital media players?|sound system\w*|"
              r"media players?|"
              r"drum machines?|digital tuners?|"
              r"controller boards?|remote controls?|"
              r"single[ -]board computers?|electronic doorbells?|travel mirrors?|"
              r"camera bags?|photographic filters?|beverage dispens(?:er|ing unit)\w*|"
              r"pouring taps?|beer dispensers?|beverage coolers?|water dispensers?|"
              r"camera triggers?|mounting brackets?|"
              r"bag straps?|back[ -]?pack straps?|sleeping bags?|portable cooking pots?|"
              r"garden equipment|composting machine|home composter|folding workbench|"
              r"electronic timers?|weather monitor|robotic arm|powered tool\w*)\b")
TECH = rx(r"\b(?:assemble\w*|assembling|install\w*|hardware|"
          r"powered|wireless|connect\w*|part\w*|"
          r"engineer\w*|working prototype|production prototype|"
          r"manufactur\w*|final version|professional|"
          r"easy to use|dimensions|portable|construction|"
          r"programmed|batter(?:y|ies)|works|"
          r"thickness|capacity|stainless steel|"
          r"circuit board|USB|Bluetooth|made of|new patent|"
          r"technical|features|weight|easy to use|waterproof)\b")
HARDWARE_INTENT = rx(r"\b(?:invented|designed|manufactur\w*|"
                     r"produc\w*|fund\w*|created|creat(?:e|ing)|"
                     r"purchase|purchas\w*|help (?:fund|create|make|launch|us)|"
                     r"prototype|we (?:are|will|make|have)|"
                     r"want to|make some|build\w*|bring to market|"
                     r"will receive|own your own|designed for|needing|"
                     r"will (?:start|be sold|store|ship)|"
                     r"campaign will)\b")
CATEGORY = {"Theater","Dance","Film & Video","Music","Art","Journalism"}
HARDWARE = {"Technology","Design","Crafts","Art","Food","Music"}

def exclusion(title,blurb,story,rewards,category):
    if len(story.strip())<350 or len(rewards or "")<30:
        return None,None
    direct=title+" "+blurb
    full=direct+" "+story+" "+rewards
    if PROTECT.search(full) or re.search(r"\b(?:game|adventure)\b[^.!?\n]{0,40}\b(?:campaign rules|role[ -]play|ruleset|modules)\b",full,re.I):
        return None,None
    if category in CATEGORY and (s:=SHOW.search(story)) and (a:=SHOW_OFFER.search(story)) and (p:=PAID_SHOW.search(rewards)):
        return "E:funded_live_stage_production",{"story_format":s.group(),"creator_offer":a.group(),"pledge_evidence":p.group()}
    if category in HARDWARE and (item:=PHYSICAL.search(direct)) and TECH.search(story):
        # The named item must recur in the author's own launch context or pledge.
        item_rx=rx(r"\b"+re.escape(item.group().rstrip("s"))+r"s?\b")
        lines=[l for l in re.split(r"\n+|(?<=[.!?])\s+",story[:6500]) if 15<len(l)<430]
        if (section:=next((s for s in lines if item_rx.search(s) and HARDWARE_INTENT.search(s)),None)) or item_rx.search(rewards):
            evidence="creator’s project sentence" if section else "pledge reward"
            return "E:specified_funded_physical_equipment",{"named_item":item.group(),"evidence_field":evidence}
    return None,None
