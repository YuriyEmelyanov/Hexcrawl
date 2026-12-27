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
blocking = re.compile(r"\b(?:board games?|table[ -]top|boardgame\w*|D\s*&\s*D|ttrpgs?|hex[ -]crawls?|hex[ -]maps?|"
                      r"cartograph\w*|game master|dungeon master|role\splaying game book|pen[ -]and[ -]paper|"
                      r"(?:physical|printed|printable) (?:book|cards?|minis?|maps?|game)|dice set|"
                      r"miniatures?|card decks?|campaign setting|adventure module|vtt|virtual tabletop|"
                      r"companion app|based on (?:a|our|the) (?:tabletop|board)|"
                      r"generate\w* (?:a |your own )?(?:hex|maps?)|map editor|map generator)\b",re.I)
software_form=re.compile(r"\b(?:video[ -]?games?|computer games?|digital games?|mobile puzzle games?|mobile games?|"
                         r"2D platformers?|3D platformers?|digital visual novels?|mobile apps?|MMORPG\w*|FPS|"
                         r"point[ -]and[ -]click adventure|first[ -]person shooters?|"
                         r"top[ -]down shooter|third[ -]person adventure|side[ -]scroll\w*|"
                         r"pixel[ -]art platformers?|multiplayer online|online platformers?)\b",re.I)
target_system=re.compile(r"\b(?:Steam|SteamDeck|itch\.io|Google Play|Android|iOS|MacOS|Linux|Windows|PCs?|"
                         r"PS4|PS5|Xbox(?: One)?|Nintendo Switch|Playstation(?: [1-5])?|"
                         r"Unreal Engine|Unity3D|GameMaker Studio)\b",re.I)
platform_statement=re.compile(r"\b(?:coming to|build for|release\w* (?:to|for|on)|play(?:able)? on|"
                              r"game for|launch on|available (?:on|for)|app for|versions? for|"
                              r"developed (?:in|with|for)|download on|planned for)\s+(?:the\s+)?",re.I)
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
    form=software_form.search(title+" "+pitch)
    target=target_system.search(pitch)
    linked=target and any(0<=target.start()-q.end()<=10 for q in platform_statement.finditer(pitch))
    if not target or not form or (not linked and not re.search(r"games/(?:video games|mobile games)",category or "")):
        continue
    output.append(dict(platform="Kickstarter",native_id=nid,launch_year=int(dt[:4]),launch_utc=dt,title=title,
                       pitch=pitch,canonical_url=route,outcome_as_reported=outcome,source_category=category,
                       source_url=source,source_locator={"file_or_archive_member":member,"physical_line":line,
                       "archive_group":group,"identity_source":identity},evidence_terms=[form.group(),target.group()],
                       linked_to_digital_release=bool(linked)))
output.sort(key=lambda r:(r["launch_year"]>2018,not r["linked_to_digital_release"],r["launch_year"],r["native_id"]))
(root/"r6-digital-games.json").write_text(json.dumps(output,ensure_ascii=False))
print(len(output),collections.Counter((r["launch_year"]>2018,r["linked_to_digital_release"]) for r in output))
