"""Corroborate original offers against independent publisher product metadata."""
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit
from adjudicate_author_links import tokens, MIXED
from specific_formats import STRONG_RISK
import reconcile

FORMATS={
 "published_fixed_book":r"hardcover|paperback|novella|graphic novel|illustrated (?:novel|book)|poet\w* collection|anthology|audiobook|picture book|children.s book|comic book|manga volume|book of essays",
 "published_physical_merchandise":r"enamel pin|acrylic charm|keychain|vinyl sticker|embroidered patch|jumbo plush|plushie|art prints?|jigsaw puzzle|\b54 (?:standard|classic|playing) cards",
 "published_display_miniature_files":r"3d print(?:able|ed)? (?:minis|miniatures|models|figurines)|\bSTL\b|\d+mm scale|3d files|printable figures",
 "published_electronic_video_game":r"\bSteam\b|video ?games?|game boy|windows pc|ios app|app store|google play|nintendo switch",
 "published_tactical_map_product":r"battle ?maps?|tactical maps?|encounter maps?|one.inch squares?|top.down .* maps?",
 "published_physical_device":r"titanium pry ?bar|coffee grinder|mechanical keyboard|wireless earbuds|record player|\bdash cam\b|food thermometer|laser measure|kitchen scale|bike pump|board game organizer",
 "published_fixed_game_format":r"family board game|deck.building card game|worker placement board game|trick.taking game|\broll.and.write\b|\bcollectible card game\b|\btabletop miniatures wargame\b",
 "published_exact_divination_deck":r"\b(?:tarot|oracle) (?:card )?deck\b|\b78.card tarot\b|\b78 traditional tarot cards\b",
 "published_specific_goods":r"plush companion|\bplush toy\b|scented candle|fountain pen|sewing patterns?|cycling jersey|winter jacket|sleep mask|\bjewelry box\b|hiking backpack|\btri.fold wallet\b|travel mug|\bhandmade leather wallet\b|\bportable power station\b|tabletop gaming table|\bmechanical watch\b|\bautomatic watch\b|diorama book ?nook|book ?nook kit|\bLED flashlight\b|\bdart blaster\b|\bdie.cast car\b",
 "published_creator_specific_consumer_good":r"indoor herb garden|wine aerator|manual espresso maker|fountain pen ink|nonstick frying pan|leather satchel|canvas backpack|wool socks|merino wool (?:socks|shirt)|folding bicycle lock|cycling helmet|(?:USB.C |wireless )charging (?:dock|pad)|Bluetooth speaker|camera lens cap|camera tripod|camping stove|robot vacuum|portable projector|acoustic guitar stand|guitar effects pedal|embroidered hat|trucker hat",
 "published_explicit_educational_or_limited_print":r"photo book|photography book|photobook|cookbook|recipe book|wall calendar|desk calendar|daily planner|writing journal|sketchbook|travel photo journal|children.s coloring book|poster print",

 "published_fixed_music_release":r"\b(?:12.inch|7.inch|180 gram) vinyl\b|\bdebut LP\b|\b(?:debut|sophomore|first|second|third) (?:studio |full.length )?album\b|\b(?:debut|first) EP\b|\b(?:new|on) vinyl LP\b",
 "published_narrative_recording":r"feature film|documentary|musical album|vinyl albums?|music album|studio album|\bfiction podcast\b|recorded on vinyl|short films?",
}
FORMS={k:re.compile(r"\b(?:"+v+r")\b",re.I) for k,v in FORMATS.items()}
TACTICAL_MIX=re.compile(r"hexcrawl|hexag|hex map|hex grid|\bhex\b|regional|overland|world map|terrain generation|procedural|generate.*maps?|sandbox",re.I)
RPG_SCOPE=re.compile(r"\b(?:role[ -]?playing|ttrpg|rpg|gamebook|dnd|d&d|dungeons (?:and|&) dragons|call of cthulhu|hex crawl|mapmak(?:er|ing)|cartograph\w*)\b",re.I)
PHYSICAL_MIX=re.compile(r"hexcrawl|hexag|hex map|hex grid|campaign setting|regional|adventure module|scenario pack|includes?.{0,26}(?:book|rules|maps)|map tiles?|world map",re.I)

def title_anchor(original,offer):
    a=tokens(original)
    b=tokens(offer)
    allowed=set(a)
    if not a or not b:
        return None
    overlap=set(a)&set(b)
    if (len(overlap)>=2 and len(overlap)>=min(4,len(set(b))-1) and len(overlap)/min(len(set(b)),len(allowed))>=0.65
        and any(w in overlap for w in a[:2])):
        return " ".join(w for w in dict.fromkeys(a) if w in overlap)
    return None

def assess(row,page):
    fields=page["fields"]
    schema=[item for item in page["schema"] if item.get("@type") in ("Product","Book","VideoGame","MobileApplication","Movie","MusicAlbum","SoftwareApplication")]
    titles=[r.get("name","") for r in schema]
    titles.extend(fields.get(name,"") for name in ("og:title","twitter:title"))
    titles.extend(h["value"] for h in page["headings"] if h["tag"]=="h1")
    anchor=next((x for x in (title_anchor(row["title"],t) for t in titles) if x),None)
    if not anchor:
        return None,"no_strong_product_name_match"
    exact_desc=[item.get("description","")+" "+item.get("category","")+" "+item.get("@type","") for item in schema]
    exact_desc.extend(fields.get(name,"") for name in ("og:description","description","twitter:description"))
    details=" ".join(exact_desc)
    title=" ".join(titles)
    original=" ".join([row["title"],row["pitch"],row.get("profile_blurb") or "",*row.get("alternate_offer_texts",[])])
    if not details.strip():
        return None,"publisher_description_unavailable"
    matches=[]
    for rule,pattern in FORMS.items():
        quoted=pattern.search(title+" "+details)
        if not quoted:
            continue
        if rule=="published_tactical_map_product":
            if re.search(r"cartograph|mapmaking|art bits|world maps?|map assets|map icon",row["title"],re.I):
                continue
            if re.search(r"magic item|compendium|bestiar|rulebook|adventure module",row["title"],re.I):
                continue
            if TACTICAL_MIX.search(original+" "+details):
                continue
        elif rule=="published_display_miniature_files":
            if PHYSICAL_MIX.search(original+" "+details+" "+page["final_url"].replace("-"," ")) or re.search(r"adventure module|campaign book|5e adventure",details+" "+page["final_url"].replace("-"," "),re.I):
                continue
            if not (re.search(r"miniatur|figurine|STL|3d print",original,re.I) and re.search(r"miniatur|figurine",title+" "+details,re.I)):
                continue
        elif rule=="published_fixed_book":
            if RPG_SCOPE.search(original) or STRONG_RISK.search(original+" "+details) or MIXED.search(original) or re.search(r"card game|tarot|oracle|deck|\bOSE\b|\bbestiar|\bRPG\b|module|rulebook|compendium|campaign setting",row["title"],re.I):
                continue
        elif rule=="published_physical_merchandise":
            if STRONG_RISK.search(original+" "+details) or MIXED.search(original) or re.search(r"cards?|deck|\bRPG\b",row["title"],re.I):
                continue
        elif rule in {"published_specific_goods","published_creator_specific_consumer_good","published_explicit_educational_or_limited_print"}:
            if not pattern.search(original) or RPG_SCOPE.search(original) or STRONG_RISK.search(original+" "+details) or MIXED.search(original):
                continue
        elif rule in {"published_exact_divination_deck", "published_fixed_game_format"}:
            if RPG_SCOPE.search(original) or TACTICAL_MIX.search(original+" "+details) or STRONG_RISK.search(original+" "+details):
                continue
            if not pattern.search(original) or not re.search(r"tarot|oracle|board game|card game|miniatur|wargame",original,re.I):
                continue
        elif STRONG_RISK.search(original+" "+details) or MIXED.search(original):
            continue
        if rule=="published_electronic_video_game" and not re.search(r"store\.steampowered\.com/app/|apps\.apple\.com|play\.google\.com|\.itch\.io/|nintendo\.com",page["final_url"]):
            continue
        matches.append((rule,quoted.group()))
    if len(matches)!=1:
        return None,"mixed_or_unestablished_published_format"
    rule,detail=matches[0]
    return {"rule":"exact_creator_link_"+rule,"matched_name":anchor,"publisher_format_witness":detail[:140],
            "publisher_page_fingerprint":page["head_and_page_prefix_sha256"],"verified_publisher_url":page["final_url"]},None

def main(repo,ref,folder,predecessor):
    _, reviewed=reconcile.replay(repo,ref)
    rows={r["native_id"]:r for r in map(json.loads,(predecessor/"archive-candidate-originals.ndjson").open())}
    pages={r["source_url"]:r for r in map(json.loads,(folder/"creator-pages.ndjson").open())}
    queued=list(map(json.loads,gzip.open(predecessor/"indexed-archive-creator-links.ndjson.gz","rt")))
    copies=Counter(r["publisher_link"] for r in queued)
    already_documented = json.loads((folder/"historical-exact-holds.json").read_text())
    already_credited = set(json.load(gzip.open(folder/"legacy-credited-native.json.gz","rt")))
    prioritized = {r["native_id"] for r in map(json.loads,gzip.open(folder/"priority-tranche.ndjson.gz","rt"))}
    stats=Counter()
    with (folder/"creator-format-matches.ndjson").open("w") as accept,(folder/"creator-format-unresolved.ndjson").open("w") as hold:
        for record in queued:
            n=record["native_id"]
            if n not in prioritized:
                continue
            if n in already_credited or str(n) in already_documented:
                stats["legacy_exact_evidence_already_documented"]+=1
                continue
            if ("Kickstarter",n) in reviewed:
                stats["prior_reviewed"]+=1
                continue
            row={**rows[n],**record}
            page=pages.get(row["publisher_link"])
            if copies[row["publisher_link"]]>1:
                result,why=None,"shared_creator_link"
            elif not page or page["status"]!="read" or page.get("http")!=200:
                result,why=None,(page or {}).get("status","not_yet_requested")
            else:
                result,why=assess(row,page)
            if result:
                row.update(result,status="excluded_explicit_non_target_offer")
                print(json.dumps(row,ensure_ascii=False),file=accept)
                stats["raw_matches"]+=1
                stats[result["rule"]]+=1
            else:
                row["reason"]=why
                print(json.dumps(row,ensure_ascii=False),file=hold)
                stats[why]+=1
    (folder/"creator-format-audit.json").write_text(json.dumps(stats,indent=2)+"\n")
    print(json.dumps(stats))

if __name__=="__main__":
    main(*(Path(x) for x in sys.argv[1:]))
