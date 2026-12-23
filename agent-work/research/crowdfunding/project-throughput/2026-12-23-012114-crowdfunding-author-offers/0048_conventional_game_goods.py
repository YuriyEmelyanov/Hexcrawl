"""Find archived campaigns which explicitly fund a digital game."""
import collections
from importlib import import_module
import json
from pathlib import Path
import re
import sqlite3

root = Path(__file__).parent
pending={row[1]:row for row in map(json.loads,(root/"r5-kickstarter-next-cache-keys.jsonl").open())}
known=set(json.loads((root/"r5-throughput-exact-known-for-next.json").read_text()))
for name in ("r6-kickstarter-ranked.json","r6-xridge-explicit.json","r6-xridge-ranked.json","r6-localized-offers.json"):
    known.update(x["native_id"] for x in json.loads((root/name).read_text()))
known.update((244108867,616278024,900158115,1623928728,1858195447))
blocking=re.compile(r"\b(?:hex\w*|role[ -]?play\w*|rpgs?|ttrpgs?|dungeons?|game master|dungeon master|d\s*&\s*d|adventure module|campaign setting|fantasy world|card[ -]driven narratives?|"
                    r"miniatures?|dice|deck.building|deck builder|expand\w* world|map\w*|scenario\w*|table[ -]top setting|additional game|bonus game|two games|pack of games|randomly generat\w*)\b",re.I)
explicit = [
 ("standard_playing_cards",r"\b(?:standard (?:deck|playing cards)|52[ -]card deck|poker[ -]size[d]? playing cards|deck of playing cards|poker deck|deck of cards for poker|traditional playing cards)\b",
  r"\b(?:spades?|diamonds?|hearts?|clubs?|jokers?|deck|face cards?|suits?|custom pips?|poker|52 cards?|card backs?|card faces?|number cards?)\b"),
 ("conventional_chess_equipment",r"\b(?:chess set|chess board|chessboard|chess pieces|chess clock)\b",
  r"\b(?:queen|king|knights?|pieces|64 squares|board|magnetic|folding|squares|games? of chess|cast brass|hand[ -]carved)\b"),
 ("conventional_puzzle_edition",r"\b(?:jigsaw puzzle|jigsaw puzzles|\d{3,4}[ -]piece puzzle)\b",
  r"\b(?:wood|laser[ -]cut|wooden|pieces|piece count|illustrat\w+|watercolor|print\w*|paint\w*|photo\w*|interlock\w*|shaped pieces)\b")
]
rules=[(code,re.compile(a,re.I),re.compile(b,re.I)) for code,a,b in explicit]
evidence={}
for fname in ("1621-creator-cache.sqlite","171944-bitmorse-source.sqlite"):
    with sqlite3.connect(root/fname) as db:
        for record in db.execute("select * from archives"):
            nid=record[0]
            if nid in known or nid not in pending:
                continue
            evidence.setdefault(nid,[]).append(record)
output=[]
for nid,repeats in evidence.items():
    expected=pending[nid]
    matching=[r for r in repeats if (r[7],r[8],r[9])==(expected[2],expected[3],expected[4])]
    if not matching or any(blocking.search((r[1] or "")+" "+(r[6] or "")) for r in repeats):
        continue
    nid,title,dt,category,outcome,route,pitch,source,line,member,identity,group=matching[0]
    for code,offer,detail in rules:
        a=offer.search(title+" "+pitch)
        b=next((x for x in detail.finditer(pitch) if not a or x.group().casefold() not in a.group().casefold()),None)
        if not (a and b):
            continue
        output.append(dict(platform="Kickstarter",native_id=nid,launch_year=int(dt[:4]),launch_utc=dt,title=title,
                           pitch=pitch,canonical_url=route,outcome_as_reported=outcome,source_category=category,
                           source_url=source,source_locator={"file_or_archive_member":member,"physical_line":line,
                           "archive_group":group,"identity_source":identity},evidence_terms=[a.group(),b.group()],
                           rule_id=code))
        break
output.sort(key=lambda r:(r["launch_year"]>2018,r["rule_id"],r["launch_year"],r["native_id"]))
(root/"r6-conventional-game-goods.json").write_text(json.dumps(output,ensure_ascii=False))
print(len(output),collections.Counter((r["launch_year"]>2018,r["rule_id"]) for r in output))
