"""Resolve a precise creator offer corroborated by the same output in a public reward."""
from pathlib import Path
import sys
import re

import standalone_executable as runner
from adjudicate_retained_creator_stories import MIXED, TABLE, norm, words

OTHER = words(r"rpgmaker|video games?|table games?|game campaign|mapmaking|table top|world map|"
              r"hex tiles?|hex maps?|historical game simulation|choose.your.own|"
              r"board games?|card game|collectible deck|tarot|slipcase of rules|"
              r"interactive story|mixed reality|virtual reality|augmented reality|"
              r"can be printed and played|rpg based on|based on my game|"
              r"new edition|previous campaign|earlier campaign|retry|relaunch")
TIERS = words(r"backers? will receive|you get|you will get|you.ll get|you receive|you will receive|"
              r"shipped|shipping included|shipping|we.ll (?:send|give)|includes?|delivered|"
              r"reward|copies of|download|signed|one|two|three|pair of|hardcover|"
              r"paperback|physical|cd|dvd|stainless steel|\d+ tickets?|special edition")
SPEC = {
 "cinema": (
    r"documentary (?:film|feature|short|series|about|that)|feature documentary|"
    r"animated short|short film|feature film|independent film|stop.motion animation|"
    r"documentary cinema|thesis film|film festival premiere|film on the life",
    r"film crew|filming|cinematograph\w*|post.production|director of photography|"
    r"actress|actors?|narrator|screen\w*|film festival|shooting|cinema|"
    r"art direction|crew|camera|film editing|color grading|movie score",
    r"dvd|blu.ray|screenings? of (?:the|our|my) (?:film|doc|movie)|"
    r"film download|premiere tickets?|viewing link|movie poster and.*dvd|"
    r"download of (?:the|our|my) (?:short|movie|film|documentary)|"
    r"final cut|link to (?:the|my) (?:movie|film|documentary)"),
 "studio_music": (
    r"studio album|full.length album|debut album|first album|new album|"
    r"vinyl record|new ep|new single|\d+.track ep|new collection of songs|"
    r"recording a (?:\w+ )?(?:cd|album)|release our debut|original music album",
    r"guitar|recording|studio|musician|music track|songwriter|composer|vocals?|"
    r"violins?|mastering|sheet music|percussion|viola|mixing|pressing|"
    r"orchestra|performance|touring band|instrumental",
    r"autographed cd|signed cd|cd.*album|album.*cd|your (?:digital |physical )?copy of (?:the|our|my) album|"
    r"vinyl pressing|physical album|digital album|download.*(?:album|songs)|"
    r"copy of (?:the|our|my) ep|the entire album|mp3 download|vinyl and"),
 "ordinary_book": (
    r"novel\b|graphic novel|poetry collection|short story anthology|"
    r"photographic book|historical memoir|children.s book|"
    r"picture book|photo book|cookbook|comic book series|printed magazine",
    r"author|story|inked|lettering|page\w*|photograph\w*|illustr\w*|"
    r"chapter|comics|writer|paperback|publisher|editor|recipe|librar\w*|"
    r"narrat\w*|my manuscript|printing|reader|literary",
    r"signed (?:edition|paperback|hardcover|magazine|book|copy of the book)|"
    r"printed copy of (?:the|my|our) (?:book|magazine|zine|novel|comic)|"
    r"hardcover copy|hardback copy|paperback copy|pdf copy of (?:the|our) (?:book|comic|novel)|"
    r"copy of (?:the|my|our) (?:book|magazine|zine|novel|comic)"),
 "brew_or_food": (
    r"craft brewery|beer brewery|microbrewery|micro.distillery|coffee roastery|"
    r"coffee shop|community kitchen|commercial kitchen|artisanal chocolate|"
    r"food truck|vegan bakery|artisan bread|local farm|maple syrup production",
    r"brew\w*|ingredients|bottl\w*|grains?|yeast|cocoa|tast\w*|"
    r"cooking|recipes?|barista|roast\w*|oven|kitchen|baking|prepar\w* food|"
    r"lease|local customers|suppliers|cup of coffee|cuisine",
    r"bottles? of (?:the|our) \w+|\d+ (?:bags of|bottles of|cups of|bars of|pints of)|"
    r"beer tasting|whisky tasting|tasting menu|round of drinks|food for two|"
    r"bakery tour|tour of the brewery|gift voucher for the (?:cafe|restaurant)|"
    r"free meal|chocolate box|coffee beans"),
 "stage": (
    r"stage play|stage production|theatrical production|puppet theatre|"
    r"dance performance|dance theatre|live performance|comedy show|"
    r"live concert|recital|theatre festival|musical theatre|original musical",
    r"costum\w*|lighting|actors?|rehears\w*|performer\w*|"
    r"stage|musicians?|venue|theatre|audience|seats|curtains|sound system",
    r"ticket\w* to (?:the|one|our|my) (?:show|performance|concert|recital|play|opening)|"
    r"admission for|two tickets|two seats|front row seats|opening night tickets|"
    r"invitation to opening night|ticket to one performance"),
 "equipment_audio_or_recording": (
    r"guitar (?:pedal|pickup|amplifier|preamp)|microphone (?:stand|mount|arm)|"
    r"audio interface|phono preamp|headphone amplifier|wireless microphone|"
    r"in.ear monitor|loudspeaker|bluetooth speaker|"
    r"camera stabilizer|lens adaptor|tripod head|camera gimbal|portable photo booth",
    r"stereo|bluetooth|wireless|audio|cables?|electronics|amplifier|"
    r"sound|batter\w*|circuit\w*|solder\w*|photograph\w*|"
    r"camera|lens|focus|exposure|camera equipment|manual switch|3d.printer|"
    r"electronic component\w*",
    r"bluetooth speaker|lens adaptor|single microphone|pair of headphones|earbuds|"
    r"loudspeaker|camera gimbal|headphone amplifier|guitar pedal|microphone|photo booth|"
    r"camera stabilizer|audio interface|guitar pickup|guitar amp"),
 "real_lighting": (
    r"led flashlight|led lantern|flashlight|bike light|rechargeable headlamp|"
    r"smart light bulb|desk lamp|task light|portable lantern|reading lamp",
    r"leds?|usb|lumens?|watt\w*|brightness|light bulbs?|luminosity|"
    r"battery|biking|cycling|plug|charging|reading|housing|alumin\w*",
    r"flashlight|lantern|headlamp|light bulb|one (?:desk lamp|task light|bike light|reading lamp)"),
 "real_wearable": (
    r"running shoes?|hiking boots?|everyday backpack|hiking backpack|sports bra|"
    r"wool socks?|compression socks|rain jacket|raincoat|rain boots?|"
    r"tailored suit|hoodie|t.shirt line|athletic apparel|yoga pants",
    r"size\w*|fabric|cotton|woven|waterproof|stitch\w*|jacket|"
    r"wear\w*|lining|strap\w*|leather|clothes|buckle|zipper|wash|"
    r"pocket|nylon|seam\w*",
    r"pair of (?:socks|shoes|boots|pants)|(?:one|your) (?:backpack|jacket|hoodie|t.shirt|raincoat)|"
    r"your size|t.shirt in your size|backpack and|select your size"),
}
RULES=[(k,words(a),words(b),words(c)) for k,(a,b,c) in SPEC.items()]

def inspect(row):
    title, pitch, story=(norm(row.get(k)) for k in ("title","blurb","story"))
    rewards=[norm(t) for t in (row.get("rewards") or [])]
    if len(story)<220 or not rewards:
        return None
    alternates=[norm(s) for k in ("alternate_blurbs","alternate_topic_texts","alternate_reward_texts") for s in row.get(k,[])]
    witness=title+" "+pitch
    for t in (witness,story,*rewards,*alternates):
        if TABLE.search(t) or MIXED.search(t) or OTHER.search(t):
            return None
    chosen=[]
    for rule, shape, work, fulfillment in RULES:
        item=shape.search(witness)
        repeat=shape.search(story)
        activity=work.search(story)
        if not (item and repeat and activity):
            continue
        if not set(item.group().split()) & set(repeat.group().split()):
            continue
        tier=next((m for t in rewards if TIERS.search(t) and (m:=fulfillment.search(t))),None)
        if not tier:
            continue
        chosen.append(dict(rule="original_paid_output_"+rule,digital_format=item.group(),
                           release_platform=tier.group(),interface_evidence=activity.group()))
    return chosen[0] if len(chosen)==1 else None

if __name__ == "__main__":
    runner.inspect = inspect
    runner.main(*map(Path,sys.argv[1:]))
