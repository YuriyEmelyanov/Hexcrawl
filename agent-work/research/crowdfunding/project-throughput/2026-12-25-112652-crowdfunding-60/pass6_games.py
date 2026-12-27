"""Look for well-specified games with non-RPG mechanics, even under Games."""
from collections import defaultdict
from hashlib import sha256
import json
import re
import sqlite3

from pass4 import guard,root
for src in ('readback-fourth','readback-fifth'):
    for line in (root/src/'refs.tsv').read_text().splitlines():
        ix,_,_,platform = line.split('\t')
        if platform=='Kickstarter':
            for row in map(json.loads,(root/src/f'{ix}.ndjson').open()):
                guard.add(row[0] if isinstance(row,list) else row['native_id'])
for pattern in ('pass5-*.ndjson','broad5-*.ndjson','more5-*.ndjson','pass6-*.ndjson','action6-*.ndjson'):
    for path in root.glob(pattern):
        for row in map(json.loads,path.open()):
            guard.add(row[0])

# Generic 'board game', 'dice' and 'tabletop' alone do not describe the offer.
hold = re.compile(r'(?i)\b(?:3d\s+print\w*|stl\s+files?|magic\s+system|warhammer\w*|gamemaster|role[\s-]*play\w*|t\s*t\s*rpg|rpg\w*|game\s+master|sandbox|dungeon\w*|d\s*&\s*d|dnd|hex\w*|campaigns?|adventures?|world\s*build\w*|cartograph\w*|maps?|regional|explor\w*|narrative|story\s*tell\w*|fantasy|lore|quests?|treasure|rulebooks?|pathfinder|osr|miniatures?|pen\s+and\s+paper|roll\s*20|foundry|solo\s+play|system\s+agnostic|tile\s+placement|d20|5e|fight\s+monsters|terrain|table\s*top\s+simulator|illustrated\s+world|character\s+(?:generation|creation|sheets?))\b|桌遊|桌游|六角格|テーブルトーク')

rules = {
    'defined single-purpose party or relationship game':r"\b(?:conversation\s+cards?\s+(?:for\s+(?:couples|friends|families)|to\s+(?:connect|strengthen|start))|card\s+game\s+for\s+(?:couples|date\s+night|bridal\s+showers|bachelorette\s+parties|baby\s+showers)|(?:party\s+|card\s+|drinking\s+)?game\s+(?:of|based\s+on)\s+(?:truth\s+or\s+dare|charades|puns|tongue\s+twisters|internet\s+memes)|(?:the\s+game\s+of\s+charades|classic\s+charades|a\s+charades\s+game|caption\s+contest|caption\s+game|captioning\s+game|pun\s+card\s+game|card\s+game\s+of\s+puns|word\s+association\s+card\s+game|team\s+word\s+game|vocabulary\s+card\s+game)|(?:pregame|pre.party|party|pub)\s+(?:drinking|beer\s+pong)\s+(?:card\s+)?game|(?:quiz|trivia)\s+about\s+(?:baseball|football|geography|science|history|films?|music|sports|movies)|memory\s+matching\s+(?:card\s+)?game|memory\s+game\s+for\s+(?:children|kids|toddlers))\b",
    'defined screen operation or arcade game':r"\b(?:a\s+(?:top.down|isometric)\s+(?:shooter|racer)|(?:twin.stick|shoot.em.up|scrolling)\s+(?:arcade\s+)?shooter|(?:arcade\s+)?beat.em.up\s+(?:game|video\s+game|action\s+game)|fighting\s+game\s+for\s+(?:android|steam|pc|ios|windows)|arcade\s+(?:race|racer|racing|shooting|shooter)\b|(?:classic\s+)?brick.breaker\s+game|arcade\s+brick.breaker|pinball\s+simulator|visual\s+novel\s+for\s+(?:pc|steam|switch|android|ios)|(?:android|ios|pc)\s+(?:puzzle|platform|racing|fighting|memory|rhythm|pinball)\s+game|(?:math|arithmetic|spelling)\s+(?:practice|learning)\s+game|(?:virtual|realistic)\s+(?:train|fishing|car|racing|truck|cycling|flight)\s+simulation)\b",
    'specified classic sport or puzzle product':r"\b(?:(?:custom|traditional|luxury|standard|full.size)\s+(?:checkers|domino|dominoes|backgammon|cribbage|foosball|crokinole|carrom)\s+(?:game|board|set|table)|(?:mahjong|mah\s+jongg?|dominoes)\s+tiles?\s+made|(?:classic|traditional|standard)\s+(?:mahjong|mah\s+jongg?|bridge|euchre|cribbage)\s+(?:card\s+)?set|(?:wooden|portable|foldable|aluminum|regulation|miniature)\s+(?:basketball\s+hoop|billiard\s+table|pool\s+table|basketball\s+goal|croquet\s+set|horseshoe\s+set|dart\s+board)|(?:2[05]0|300|500|1000|1500|2000)\s+pieces?\s+(?:wooden\s+)?puzzle|(?:logics?|sliding|interlocking)\s+(?:cube|puzzle)\s+for\s+(?:kids|children|adults))\b"
}
rules = [(name,re.compile(expr,re.I)) for name,expr in rules.items()]
platformer = re.compile(r'(?i)\b(?:mobile|android|ios|windows|steam|xbox|playstation|switch|console|video\s+game|indie\s+game|pc|2d|3d|demo)\b')
matches,held={},set()
with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    for i,ar,ix,day,title,pitch,category in db.execute('select * from witness'):
        if i in guard:continue
        txt=title+' '+pitch
        if hold.search(txt):held.add(i);continue
        if i in matches or len(re.findall(r'[^\W\d_]+',pitch))<7 or category.split('/')[0] not in {'games','crafts','design','publishing','technology'}:
            continue
        for basis,rule in rules:
            if basis=='defined screen operation or arcade game' and not (category.endswith('/video games') or platformer.search(txt)):
                continue
            if (hit:=rule.search(pitch)) or (len(pitch.split())>=10 and (hit:=rule.search(title)) and re.search(r'(?i)\b(?:game|puzzle|card\w*|chess|deck|players?|simulator|platformer)\b',pitch)):
                matches[i]=(ar,ix,day,title,pitch,category,basis,hit.group())
                break
    batches,audit=defaultdict(list),defaultdict(list)
    for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
        if i in held or i not in matches or i in {308943054,729843232,623613718,419593740,2029637714}:continue
        ar,ix,day,title,pitch,category,basis,proof=matches[i]
        batches['games6-early' if date[:4]<='2018' else 'games6-later'].append([i,date,ar,ix,url,day,title,category,basis,proof,src,index])
        audit[basis].append([sha256(str(i).encode()).hexdigest()[:14],i,title,proof,pitch])
for name,rows in batches.items():
    (root/(name+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
(root/'games6-audit.json').write_text(json.dumps({tag:sorted(rows)[:27] for tag,rows in audit.items()},ensure_ascii=False))
print({name:len(rows) for name,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()})
