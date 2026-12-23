"""Find reviewable Kickstarter pitches with two corroborating author statements."""
import collections
from importlib import import_module
import json
from pathlib import Path
import re
root=Path(__file__).parent
native=import_module("2257_kickstarter_specific_pitch")
all_rows=json.loads((root/"r6-master-all-ranked.json").read_text())
held={r["native_id"] for r in json.loads((root/"r6-master-first.json").read_text())}
patterns=[
("explicit_recording_project",r"\b(?:our|my|a|the|this) (?:first |second |debut |new |latest |studio |original |full-length )?(?:album|record|EP|vinyl)\b",
 r"\b(?:record|studio|music|mastering|pressing|CDs?|compos\w*|songs?|release|guitar|jazz|music|vocals?|acoustic|tracks?|choir)\b"),
("explicit_film_project",r"\b(?:short film|feature film|independent film|student film|film documentary|documentary film|documentary about)\b",
 r"\b(?:producer|post.production|finishing|shooting|cast|footage|screening|edit\w*|film festival|director|cinematograph\w*|crew|camera|film school)\b"),
("explicit_hospitality_offer",r"\b(?:food truck|food cart|coffee shop|small bakery|our bakery|our restaurant|new restaurant|roastery|coffee roaster|craft brewery|microbrewery|ice cream shop)\b",
 r"\b(?:sourdough|food|kitchen|menus?|ingredients?|recipes?|baking|coffee beans|brewing|farmers?|local|cooking|serve|beer|chefs?|roast\w*|taste|pastr\w+)\b"),
("explicit_static_print",r"\b(?:illustrated novel|graphic novel|poetry collection|photography book|artbook|art book|book of poems|book of photographs|cookbook|comic books?|children[’']s book|picture book)\b",
 r"\b(?:pages?|written|chapters?|hardcovers?|paperbacks?|illustrat\w*|print run|printing|binding|paper stock|recipe\w*|published|full colo[u]?r|poem\w*|fine art)\b"),
("explicit_stage_performance",r"\b(?:stage play|stage production|theatrical production|live performance|new play|one.act play|original musical|dance performance|puppet show|touring theater|touring theatre|Fringe festival|theatre festival|choir concert)\b",
 r"\b(?:actors?|composers?|choreograph\w*|audiences?|perfor\w* on stage|costumes?|rehearsals?|venue|opening night|tickets?|premiere)\b"),
("explicit_household_equipment",r"\b(?:phone stand|charging dock|tablet holder|phone charger|bicycle trailer|phone mount|camera mount|bike rack|bike pump|bicycle pump|"
  r"desk lamp|travel mug|coffee grinder|water bottle|fountain pen|leather bag|camping stove|folding chair|noise.cancell\w+ headphones|wireless earbuds|portable speaker|bed sheet|roller skates|"
  r"electric longboard|electric skateboard|electric scooter|home thermostat|shoe insoles?|wrist watch|sunglasses|wristwatch|dog leash|dog collar|running shoes|ice cube tray|kitchen utensil|"
  r"toothbrush|solar panel|phone grip|leather jacket|power bank|bicycle helmet|electric bike|bike helmet|knife sharpener)\b",
 r"\b(?:fabric\w*|stainless|manufactur\w*|leather|steel|cotton|made of|fits?|product design|fasten\w*|prototype|alumini?um|waterproof|made from|mount\w*|sensor|plastic|weights?|lightweight|silicone|"
 r"consumer hardware|waxed|handmade|durable|weatherproof|battery|charge|handling|engineered|retail|guarantee)\b")
]
patterns=[(code,re.compile(a,re.I),re.compile(b,re.I)) for code,a,b in patterns]
protect=re.compile(r"\b(?:video games?|games?|gamers?|gameplay|fantasy worlds?|fictional worlds?|props?|deck|d\s*&\s*d|hex\w*|map\w*|quest\w*|"
                   r"background soundtrack|choose your own|collectible cards|stretch goal|role[ -]play\w*|"
                   r"spin.off|spinout|adapt\w+|based on a game|interactive|art and game)\b",re.I)
result=[]
for r in all_rows:
    if r["native_id"] in held or protect.search(r["title"]+" "+r["pitch"]):
        continue
    short=r["pitch"]
    match=native.review(r["title"],short)
    if not match:
        for code,offer,support in patterns:
            a=offer.search(short)
            b=next((x for x in support.finditer(short) if a and (x.end()<a.start() or x.start()>a.end()) and x.group().casefold() not in a.group().casefold()),None)
            if a and b:
                match=(code,a.group(),b.group())
                break
    if match:
        result.append(dict(r,rule_id=match[0],evidence_terms=match[1:]))
result.sort(key=lambda r:(r["rule_id"],not r["source_enrichment"],r["launch_year"],r["native_id"]))
(root/"r6-master-affirmative.json").write_text(json.dumps(result,ensure_ascii=False))
print(len(result),collections.Counter(r["rule_id"] for r in result))
