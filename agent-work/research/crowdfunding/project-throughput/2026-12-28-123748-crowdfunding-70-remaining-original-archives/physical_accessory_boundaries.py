"""Recognize tabletop accessories from their actual pledge lot and physical operation."""
from positive_scope_formats import norm, words

PROTECT=words(r"hex\w*|regional maps?|overland|wilderness (?:map|travel|rules|procedures?)|"
              r"world maps?|campaign (?:book|guide|setting|module)|role.playing rulebook|"
              r"adventure module|scenario book|quest book|game rules|adventure book|"
              r"encounter tables?|campaign toolkit|card game|includes (?:a|our) board game|"
              r"map generation|map maker|map editor|worldbuild\w*|"
              r"additional (?:games?|adventures?)|complimentary (?:game|module)|"
              r"exclusive (?:dungeon|adventure|campaign|scenario)|physical game|"
              r"funding our next game|playable campaign|relaunch")
TRANSACTION=words(r"receive|includes?|get|comes with|you.ll own|"
                  r"pledge|delivered|shipping|early bird|your choice|one|set of|"
                  r"you will receive|you get|pair|each backer")
PRODUCTS=(
 ("made_dice_and_dice_storage",
  r"dice tray|dice tower|dice box|dice vault|dice bag|dice set|"
  r"polyhedral dice|sharp.edged dice|hand.poured dice|"
  r"seven.piece dice|metal dice|resin dice|acrylic dice",
  r"to roll your dice|roll your dice|store your dice|protect your dice|"
  r"felt lining|wood grain|laser.engraved|machined|solid (?:metal|wood)|"
  r"acrylic resin|cast in|injection mold|moulded|painted numbers|"
  r"polished|magnetic lid|interchangeable trays"),
 ("made_token_currency_or_identifier",
  r"fantasy currency|fantasy coins?|metal coins?|engraved tokens?|"
  r"initiative markers?|status tokens?|condition markers?",
  r"stamped|minted|plated|wooden tokens|laser engrav\w*|"
  r"die.struck|steel dies?|zinc alloy|metal alloy|"
  r"enamel coated|millimeters? in diameter|copper plating|"
  r"antique bronze|satin finish|resin cast|mark conditions"),
 ("miniature_scene_or_rooms",
  r"dungeon tiles?|dungeon accessories|battle mats?|battle ?maps?|"
  r"tactical terrain|tabletop terrain|miniature terrain|battlefield terrain|"
  r"miniature building|miniature buildings",
  r"(?:25|28|30|32) ?mm (?:scale|models|miniatures)|"
  r"(?:scale|for) (?:25|28|30|32) ?mm|"
  r"one.inch squares?|1.inch squares?|floor plans?|"
  r"individual rooms|individual battlefields|building interiors|"
  r"modell\w* in resin|terrain for miniatures"),
)
RULES=[(k,words(o),words(f)) for k,o,f in PRODUCTS]


def bound_accessory(row):
    title,pitch,story=map(norm,(row["title"],row["blurb"],row["story"]))
    if len(story)<200 or not row["rewards"] or PROTECT.search(" ".join((title,pitch,story,*row["rewards"]))):
        return None
    intro=f"{title} {pitch} {story[:275]}"
    findings=[]
    for rule,product,function in RULES:
        main=product.search(intro)
        detail=function.search(story)
        if not (main and detail):
            continue
        label=main.group().casefold().removesuffix("s")
        lot=next((x for x in row["rewards"] if TRANSACTION.search(x) and label in x.casefold()),None)
        if lot:
            findings.append({"rule":"original_accessory_"+rule,"verdict":"excluded",
                             "scope_evidence":{"product":main.group(),"physical_use_or_scale":detail.group(),
                                               "same_product_in_paid_reward":lot[:230]}})
    return findings[0] if len(findings)==1 else None
