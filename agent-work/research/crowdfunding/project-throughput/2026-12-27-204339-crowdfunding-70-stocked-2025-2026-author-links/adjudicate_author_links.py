"""Credit original creator declarations that link and name their digitally delivered work."""
from collections import Counter, defaultdict
from html import unescape
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import unquote,urlsplit

DIGITAL=re.compile(r"\b(?:windows|macos|linux|android|ios|nintendo switch|steam|pc game|pc and|"
    r"gameboy advance|game boy|steam wishlists?|platformer|"
    r"visual novels?|dating sim\w*|otome|metroidvania|"
    r"arcade(?:.styled)? game|point.and.click (?:computer )?(?:game|adventure)|"
    r"video[ -]?games?|\d[dd]\b|city.builder|colony sim|"
    r"action rpg|simulation game|farming sim|jrpg|mmorpg|"
    r"side.scroll\w*|game engine|hack.and.slash|"
    r"pixel.art|multiplayer online|app store)\b",re.I)
GAME_NOUN=re.compile(r"\b(?:games?|visual novel[s]?|otome|jrpg|adventure|rpg|racing|"
                        r"sim(?:ulation)?|platformer[s]?|metroidvania|shooter|rogueli[kte]\w*)\b",re.I)
MIXED=re.compile(
    r"\b(?:table[ -]?top|role.playing (?:supplement|book|zine|ruleset)|"
    r"ttrpg|print.and.play|printable|dungeon master|board ?games?|"
    r"dice sets?|deck of cards|gamebooks?|game books?|"
    r"companion tabletop|companion board|figurines?|miniatures?|"
    r"plush\w*|merchandise|enamel pins?|acrylic charms?|"
    r"funding (?:the |our )?(?:art book|comic book|deck|map pack|print run)|"
    r"relaunch\w*|a second campaign|previous failed campaign|"
    r"kickstarter reboot)\b",re.I
)
MUSIC=re.compile(r"\b(?:album|ep|tracks?|tracks? of|vinyl|"
                 r"records?|band|compilation|recording|songs?)\b",re.I)
APP=re.compile(r"\b(?:applications?|apps?|install|android|iphone|ios|"
               r"smartphones?|tablet|ipads?|apple store|google play)\b",re.I)
STOP=set("a an and the or for of its to in on from at between one made play game games kickstarter early access".split())

def tokens(value):
    clean=unicodedata.normalize("NFKC",unescape(unquote(value or ""))).casefold()
    return [t for t in re.findall(r"[^\W_]+",clean) if t not in STOP and len(t)>1]

def title_match(title,slug):
    words=tokens(title)
    term=tokens(slug)
    if not words or not term:
        return None
    if len(term)==1 and term[0]==words[0]:
        return term[0]
    shared=set(words)&set(term)
    if len(shared)>=2 and len(shared)/len(set(term))>=0.5 and words[0] in shared:
        return " ".join(x for x in words if x in shared)
    return None

def assess(row):
    title=row.get("title") or ""
    pitch=row.get("pitch") or ""
    source=row["publisher_link"]
    cat=row["linked_class"]
    path=urlsplit(source).path.strip("/").split("/")
    clause=" ".join([title,pitch,row.get("profile_blurb") or "",row.get("publisher_link_text") or "",
                     *row.get("additional_original_scope",[])])
    if row["additional_links"] or MIXED.search(clause):
        return None,"mixed_offer_or_multiple_publisher_links"
    slug=path[-1] if path else ""
    if cat=="steam_work":
        match=title_match(title,slug)
        media=GAME_NOUN.search(title+" "+pitch)
        detail=DIGITAL.search(title+" "+pitch)
        if match and media and detail:
            return dict(rule="creator_original_steam_link_and_explicit_pc_format",matched_title=match,
                        explicit_format=detail.group(),creator_media=media.group()),None
    if cat=="indie_game_or_media_work":
        match=title_match(title,slug)
        media=GAME_NOUN.search(title+" "+pitch)
        detail=DIGITAL.search(title+" "+pitch)
        if match and media and detail:
            return dict(rule="creator_original_indie_link_and_explicit_digital_format",matched_title=match,
                        explicit_format=detail.group(),creator_media=media.group()),None
    if cat=="bandcamp_release":
        match=title_match(title,slug)
        media=MUSIC.search(title+" "+pitch)
        if match and media:
            return dict(rule="creator_names_a_recorded_music_release_with_its_product_link",
                        matched_title=match,explicit_format=media.group()),None
    if cat=="apple_app":
        match=title_match(title,path[-2] if len(path)>1 else "")
        media=APP.search(title+" "+pitch)
        if match and media:
            return dict(rule="creator_names_an_apple_mobile_app_with_its_product_link",
                        matched_title=match,explicit_format=media.group()),None
    return None,"creator_link_does_not_independently_establish_exact_offer"

def main(directory,files):
    pool={}
    groups=defaultdict(set)
    def link_key(record):
        uri=urlsplit(record["publisher_link"])
        steam=re.match(r"/app/(\d+)",uri.path)
        host=uri.hostname or ""
        return (record["linked_class"],steam[1] if steam else host+"/"+uri.path.strip("/"))

    for path in files:
        for record in map(json.loads,path.open()):
            n=record["native_id"]
            chosen=pool.setdefault(n,record)
            if link_key(chosen)!=link_key(record):
                chosen["additional_links"].append(record["publisher_link"])
            if chosen is not record:
                context=" ".join(record.get(k) or "" for k in ("title","pitch","profile_blurb"))
                alternate=chosen.setdefault("additional_original_scope",[])
                if context not in alternate:
                    alternate.append(context)
            groups[link_key(record)].add(n)
    possible_relaunches={n for keys in groups.values() if len(keys)>1 for n in keys}
    stats=Counter()
    with (directory/"author-link-positive.ndjson").open("w") as out,(
        directory/"kickstarter-original-author-link-holds.ndjson"
    ).open("w") as holds:
        for n in sorted(pool):
            row=pool[n]
            data,why=assess(row)
            if n in possible_relaunches:
                data,why=None,"multiple_native_launches_share_a_linked_product"
            if data:
                row.update(data,status="excluded_explicit_non_target_offer")
                print(json.dumps(row,ensure_ascii=False),file=out)
                stats["decisions"]+=1
                stats[row["rule"]]+=1
            else:
                row.update(status="hold_publisher_scope",reason=why)
                print(json.dumps(row,ensure_ascii=False),file=holds)
                stats[why]+=1
    (directory/"author-link-merge-audit.json").write_text(json.dumps({
        "counts":dict(stats),"unique_candidates":len(pool),
        "cross_native_same_work":len(possible_relaunches)},indent=2)+"\n")

if __name__=="__main__":
    main(Path(sys.argv[1]),[Path(f) for f in sys.argv[2:]])
