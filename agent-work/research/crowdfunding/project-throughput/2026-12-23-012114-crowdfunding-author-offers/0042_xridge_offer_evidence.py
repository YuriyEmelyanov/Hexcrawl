"""Find unresolved dated Kickstarter launches with explicit full-pitch offer evidence."""
from collections import Counter
import json
from pathlib import Path
import re
from importlib import import_module

root = Path(__file__).parent
prior = set(json.loads((root / "r5-throughput-exact-known-for-next.json").read_text()))
for name in ("2016-xridge-classified.json",):
    prior.update(r["native_id"] for r in json.loads((root / name).read_text())["rows"])
source = json.loads((root / "2016-xridge-joined-expanded.json").read_text())["rows"]
guard = import_module("2016_xridge_story_classification").BLOCK
families = {
    "recorded_release": (r"\b(?:debut album|music album|studio album|full[- ]length album|debut EP|new album|vinyl record|new EP|first album)\b",r"\b(?:tracklist|track listing|songs?|studio|vocals?|guitar|recording|vinyl|album release|mastering)\w*\b"),
    "film_production": (r"\b(?:short film|feature film|independent film|documentary film|documentary feature|student film|film documentary|documentary about)\b",r"\b(?:filming|shooting|actors?|crew|producer|director|cinematograph\w*|post.production|screening|festival|edited|camera|sound design)\b"),
    "described_publication": (r"\b(?:illustrated novel|graphic novel|poetry collection|photography book|artbook|art book|book of poems|book of photographs|cookbook|comic books?|children[’']s book|picture book)\b",r"\b(?:pages?|written|chapters?|hardcovers?|paperbacks?|illustrat\w*|print run|printing|binding|paper stock|recipe\w*|published)\b"),
    "dedicated_fashion_or_hardware": (r"\b(?:wristwatch|mechanical watch|sunglasses|t[ -]shirt|beard oil|skin care|skincare|ceramic mugs?|fountain pen|phone stand|charging dock|wallet|bike light|bicycle trailer|phone mount|camera mount|charging cable|backpack|headphones|wireless earbuds|solar charger|power bank|screwdriver|wall lamp|guitar pedals?)\b",r"\b(?:battery|stainless steel|solid wood|alumini?um|bolts?|fits|mount\w*|silicone|handmade|handcrafted|vegan|leather|cotton|waterproof|sensors?|wireless|USB|ingredients|manufactur\w*|material|charging|packaging)\b"),
    "community_or_food_business": (r"\b(?:community garden|community center|after.school program|animal shelter|recording studio|food truck|coffee shop|small bakery|our bakery|our restaurant|new restaurant|roastery|coffee roaster|craft brewery|microbrewery|ice cream shop)\b",r"\b(?:construction|food|equipment|classrooms?|menus?|ingredients?|recipes?|kitchen|coffee beans|brewing|farmers?|local|cooking|neighborhood|teachers?|families|students?|children)\b"),
    "staged_performance":(r"\b(?:stage play|stage production|theatrical production|live performance|new play|one.act play|original musical|dance performance|puppet show|touring theater|touring theatre|Fringe festival|theatre festival|choir concert)\b",r"\b(?:actors?|composers?|choreograph\w*|audiences?|perfor\w* on stage|costumes?|rehearsals?|venue|opening night|tickets?|premiere)\b"),
    "exclusive_digital_game":(r"\b(?:video game|arcade.style racing simulator|PC game|mobile puzzle game|platformer|mobile game|Steam game)\b",r"\b(?:Steam|Unity|Unreal Engine|PC|Windows|Android|iOS|Xbox|Playstation|Nintendo Switch|Steamworks|controller)\b")
}
patterns = {k: (re.compile(a,re.I),re.compile(b,re.I)) for k,(a,b) in families.items()}
rows = []
touched = Counter()
for r in source:
    if r["native_id"] in prior:
        continue
    short = " ".join((r["title"]+" "+r["published_description"]).split())
    story = " ".join(r["story"].split())
    if r["thematic_hold"] or guard.search(short+" "+story):
        touched["potential_RPG_or_mixed_offer"] += 1
        continue
    if not 200 <= len(story) or not r["source_url"]:
        touched["source_incomplete"] += 1
        continue
    for code,(offer,support) in patterns.items():
        a = offer.search(short)
        b = offer.search(story[:2600])
        if not (a and b):
            continue
        excerpt = story[max(0,b.start()-120):b.end()+420]
        c = support.search(excerpt)
        if not c or (c.group().casefold() in b.group().casefold()):
            continue
        row = {k:v for k,v in r.items() if k not in ("story","thematic_hold")}
        rows.append(dict(row,rule_id=code,evidence_terms=[a.group(),b.group(),c.group()],evidence_excerpt=excerpt))
        break
    else:
        touched["no_explicit_offer_and_corroborating_detail"] += 1
rows.sort(key=lambda r:(r["launch_year"],r["rule_id"],r["native_id"]))
(root/"r6-xridge-explicit.json").write_text(json.dumps(rows,ensure_ascii=False))
print(len(rows),Counter(r["rule_id"] for r in rows),touched)
