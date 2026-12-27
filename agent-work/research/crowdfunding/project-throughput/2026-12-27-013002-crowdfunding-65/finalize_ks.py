"""Credit concrete archival offers matched in a title and pitch after conflict guards."""
from collections import Counter
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlparse

folder, stock = map(Path, sys.argv[1:])
def norm(s):
    return "".join(c for c in unicodedata.normalize("NFKC",s.casefold()) if c.isalnum())
def key(row):
    path=urlparse(row["canonical_url"]).path.strip("/").split("/")
    return (path[1],norm(row["title"].removesuffix(" (Canceled)"))) if len(path)==3 and path[0]=="projects" else None
conflict=re.compile(r"\b(?:5e|5th edition|fifth edition|3.5e|fourth edition|3rd edition|pathfinder|RPG|role.play|d20|OSR|TTRPG|wargame|miniature|dice|Dungeon Master|DMs Guild|board game|player character|shadowdark|mausritter|mörk borg|mork borg|hexcrawl|old.school essentials|campaign setting|end of the world|player.s guide|bestiary|monster book|solo adventure|session zero|scenario|creature stat|demon lord|roleplaying|volume|rewards? include|add.ons?|stretch goals?|printed edition of|(?:another|new) edition|volume|version|season|part two|book [2-9]|issue [0-9]+|second chance|re.release|returning to kickstarter|back on kickstarter|additional rewards|science fiction|interactive|immersive|simulator|fan project|manga universe|series of adventures|worldbuilding|trading cards|pin collection|table.top|quest|riddle|escape room|custom dice|companion book|game|games|pc|mac|console|playstation|android|ios|dungeon|gamer|virtual reality)\b",re.I)
broad_terms={"book","publication","writing","track","record","play","screen","stage","bag","ring","pen","print","food","tea","kitchen","cake","hat","movie","music","school","band"}
special=re.compile(r"\b(?:novel|poetry|poems|memoir|cookbook|autobiograph\w+|biography|magazine|book about|book (?:on|of|for)|picture book|children.s book|photo book|joke book|textbook|coloring book|recipe book|workbook|sketchbook|first book|comedy|short film|feature film|documentary|recorded|album|concert|music video|film festival|ballet|theatr\w+|clothes|apparel|handmade|fabric|fabrics|kitchenware|restaurant|chef|shirts?|necklace|silver|gold|ink|blanket|bag for|travel bag|stationery|mugs?|manufacturer|shop|gloves?|shoes|leather|bottle|hardware|coffee beans|tea bags|brewery|brewing|beer|restaurant|sauce|cooking|recipes|chocolate|farming|organic|museum|photograph\w+|artist|exhibition|dog rescue|animal shelter)\b",re.I)
with stock.open() as f:
    rows=[json.loads(line) for line in f]
counts=Counter(key(row) for row in rows)
for f in (folder/"ks-candidates.ndjson",):
    with f.open() as source, (folder/"kickstarter-stock-decisions.ndjson").open("w") as decided, (folder/"kickstarter-stock-holds.ndjson").open("w") as held:
        for i,line in enumerate(source,1):
            row=json.loads(line)
            title,pitch=row["title"],row["pitch"]
            k=key(row)
            exact=all(p.casefold() not in broad_terms for p in row["evidence_phrase"])
            evidence=special.search(pitch)
            if k and counts[k]==1 and not conflict.search(title+" "+pitch+" "+row.get("profile_blurb","")) and (exact or evidence):
                row.update(status="excluded_explicit_non_target_offer",case_index=i)
                if evidence:row["corroborating_offer_phrase"]=evidence.group()
                print(json.dumps(row,ensure_ascii=False),file=decided)
            else:
                row.update(status="withheld",reason="Needs clearer offer wording, a distinct launch identity, or cross-check of tabletop relevance.",case_index=i)
                print(json.dumps(row,ensure_ascii=False),file=held)
