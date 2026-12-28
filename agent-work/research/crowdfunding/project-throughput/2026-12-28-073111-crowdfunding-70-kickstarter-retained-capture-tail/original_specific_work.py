"""Recognize specifically described original Kickstarter offers across source categories."""
import re
import unicodedata


def words(pattern):
    return re.compile(r"(?<!\w)(?:"+pattern+r")(?!\w)",re.I)


# Each line names a narrow offer and an independent physical feature, process,
# use, or delivery action that corroborates the same funded object.
OFFERS={
    "electronic_eye_input": (
        r"eye[ -]tracking (?:interface|device|project)|electrooculography",
        r"eye movements?|write on the computer|electrodes?|assistive communication|input device",
    ),
    "household_clock_charger": (
        r"(?:digital|alarm|bedside) clocks?|clocks? with (?:a |four |two |usb )",
        r"(?:usb|charging) ports?|battery backup|time display|wake[ -]up alarm",
    ),
    "tablet_phone_mount_or_storage": (
        r"(?:phone|tablet|iphone|smartphone) (?:holders?|docks?|mounts?|cases?)|charging (?:station|hub)",
        r"magnet\w*|rubber|device charging|usb|clamp\w*|aluminu?m|rotat\w*|protect\w*",
    ),
    "dedicated_image_frame": (
        r"digital (?:photo|picture) frames?",
        r"(?:display|add|upload|send|show|view|share) (?:your |new |the )?(?:photos?|pictures?)|photo album|lcd display",
    ),
    "portable_cold_storage": (
        r"(?:portable|smart|electric|outdoor) coolers?|portable (?:ice|cooler) chest|solar[ -]powered cooler",
        r"ice retention|insulat\w*|waterproof|retain\w* ice|oversized wheels|frozen (?:ice|for)|lockable storage",
    ),
    "beverage_preservation": (
        r"beverage preservation (?:system|device)|growler (?:cap|lid)|wine preservation system|beer growler",
        r"freshness|carbonation|pressure regulat\w*|drink co2|seal\w*|nitrogen|stainless steel",
    ),
    "drink_making_equipment": (
        r"(?:pour.over|portable|specialty|speciality) coffee (?:brewer|maker)|espresso machine|cocktail spouts?",
        r"steep\w*|pour\w*|drip\w*|filter\w*|pressure gauge|stainless steel|espresso extraction|brew\w*",
    ),
    "indoor_plant_growing_device": (
        r"(?:indoor|countertop|home) (?:plant |herb )?(?:garden|grow kit)|hydroponic\w*|grow (?:fresh )?herbs",
        r"(?:seed|plant) (?:capsules?|pods?)|reservoir|irrigat\w*|germinat\w*|grow light|float on water",
    ),
    "software_turntable_or_transcription": (
        r"software turntable|precision turntable|record player software|audio transcri(?:ption|bing) (?:app|software)",
        r"pitch control|beat.mixing|play(?:ing)? a real record|audio waveform|change playback speed|time stretch",
    ),
    "single_purpose_personal_power_device": (
        r"(?:solar|portable|usb[ -]c|external) (?:phone |usb |battery )?(?:chargers?|power (?:banks?|supplies?))",
        r"usb ports?|battery capacity|charge a (?:phone|battery)|ma[ -]?h|output voltage|solar panels?|recharge\w*",
    ),
    "edible_drink_or_food": (
        r"ice creams?|sorbets?|italian ice[sz]?|craft sodas?|vegan meals?|cider vinegar|nut butters?|fermented drinks?",
        r"pints?|litres?|bottl\w*|gallons?|ingredient\w*|freez\w*|flavo[u]?rs?|tasting|ready.to.eat",
    ),
    "printed_greetings_or_notecards": (
        r"greeting cards?|notecards?|printed stationery|note[ -]cards?",
        r"envelopes?|uncoated paper|printed stock|pack of (?:\w+ )?(?:cards|greetings)|birthdays?|note cards|paper finish",
    ),
    "physical_bathroom_or_cleaning_item": (
        r"toilet (?:paper|rolls?)|bath (?:sponges?|soaps?|bombs?)|soap bars?|laundry balls?",
        r"bars? (?:of |and )?(?:soap|caf[eé]s?)|toilet paper|rolls? of|wrapped|fragrance|wash\w*|ingredients?",
    ),
    "society_or_publishing_event_attendance": (
        r"(?:get|send|take|bring) .{1,55} to (?:[a-z][\w'-]+ ?){1,4}(?:con|expo|fair|festival|otakon)|"
        r"travel to [a-z][\w'-]+ convention",
        r"plane tickets?|travel expenses?|hotel rooms?|artist alley|flight tickets?|hotel booking|train fares?|vendor booth",
    ),
    "closed_footwear_or_textiles": (
        r"(?:cozy|warm|wool|foldable|cushioned) slippers?|winter boots?|running shoes?|"
        r"(?:printed|custom|cotton|bamboo) (?:shirts?|t[ -]shirts?|socks?)",
        r"sizing|wool|cotton|insulat\w*|rubber sole|toes?|laces?|embroider\w*|printed designs?|textile\w*",
    ),
    "source_identified_illustrated_reading": (
        r"photo books?|illustrated calendar|recipe books?|cookbooks?|graphic memoir|poetry chapbooks?|poems and essays",
        r"pages|print run|paperback|hardcover|isbn|month\w*|illustrat\w*|wall calendar|binding|recipe\w*",
    ),
    "linear_audio_sound_library": (
        r"sound effects (?:collection|library)|field recordings?|audio sample pack|sound library",
        r"wave files?|wav|recorded in|realistic sounds?|sample rates?|recording equipment|bit depth",
    ),
    "single_purpose_public_horticultural_equipment": (
        r"pollination (?:device|system)|bee hives?|vegetable irrigation|seed germination station",
        r"watering|seedlings?|nectar|flowers?|water requirements?|grow\w*|irrigat\w*",
    ),
    "published_creative_media_fixed_work": (
        r"greeting card illustration collection|documentary (?:film|series)|short documentary|documentary about",
        r"screening|cinematograph\w*|post.production|distribution rights|subtitl\w*|running time|documentary \\d+",
    ),
}
RULES={name:tuple(map(words,patterns)) for name,patterns in OFFERS.items()}
SUBSTANTIVE=words(r"receiv\w*|deliver\w*|ship\w*|one copy|a set of|a pack of|customiz\w*|order\w*|"
                  r"manufactur\w*|function\w*|made from|designed to|can be used|measurement\w*")
INTENT=words(r"we (?:are|will|want|aim|intend|introduce|have created)|help us |help me |fund\w*|"
             r"kickstarter|pre.order\w*|this project|we.re |your pledge|this campaign|backing|comes with|in this campaign")
TABLETOP=words(r"hex[ -]?(?:crawl\w*|map\w*|grid\w*)|hexagonal (?:tiles?|maps?|grids?)|"
    r"game masters?|dungeon masters?|rpg|rpgs|role[ -]?play\w*|table[ -]?top|"
    r"miniature (?:figures?|games?)|board games?|card games?|play mats?|adventure modules?|"
    r"map editors?|map making|world maps?|regional maps?|dungeons? (?:and|&) dragons|"
    r"gamebooks?|game rules|game systems?|playtests?|map packs?|dice bags?|campaign setting")
MIXED=words(r"not (?:just|merely)|more than (?:a|an)|choose between|you can also play|companion game|"
    r"planned (?:other|future) campaign|replaces the(?: old)? campaign|cancelled and relaunched|canceled and relaunched")
REGION=words(r"maps?|cartography|geographic|terrain generation|role[ -]?play\w*|table[ -]?top|"
    r"board\s+games?|miniature games?|hexcrawl\w*")

def normalize(value):
    return " ".join(unicodedata.normalize("NFKC",value.casefold()).replace("’","'").split())

def context(match, before=23, after=44):
    return re.sub(r"https?://[^\s]+","[included link omitted]",
                  match.string[max(0,match.start()-before):match.end()+after])

def original_specific_work(row):
    title=normalize(row["title"])
    pitch=normalize(row.get("blurb") or "")
    text=normalize(row.get("story") or "")
    tiers=[normalize(x) for x in row.get("rewards",[]) if x.strip()]
    combined=" ".join((title,pitch,text,*tiers))
    if TABLETOP.search(combined) or MIXED.search(title+" "+pitch):
        return None
    if len(pitch)<45 and len(text)<180:
        return None
    lead=title+" "+pitch
    strong=[]
    for rule,(named,action) in RULES.items():
        anchor=named.search(lead)
        if not anchor:
            continue
        specification=action.search(pitch)
        original_offer=named.search(pitch)
        if original_offer and specification and specification.group() not in original_offer.group() and not REGION.search(lead):
            strong.append((rule,anchor,specification,"original_campaign_pitch"))
            continue
        described=next((action.search(tier) for tier in tiers
                        if named.search(tier) and action.search(tier) and SUBSTANTIVE.search(tier)),None)
        if described:
            strong.append((rule,anchor,described,"native_pledge"))
            continue
        opening=text[:2200]
        if len(opening)<180 or not INTENT.search(opening) or not named.search(opening):
            continue
        described=action.search(opening)
        if described and described.group() not in anchor.group() and not REGION.search(lead+" "+opening):
            strong.append((rule,anchor,described,"creator_funding_description"))
    if len(strong)!=1:
        return None
    rule,anchor,proof,field=strong[0]
    return {"rule":"specific_original_offer_"+rule,"evidence_terms":[anchor.group(),proof.group()],
            "offer_evidence":context(anchor),"production_detail":context(proof),
            "secondary_witness_field":field}
