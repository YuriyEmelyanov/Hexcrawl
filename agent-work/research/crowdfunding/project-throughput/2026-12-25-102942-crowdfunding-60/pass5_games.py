"""Look for well-specified games with non-RPG mechanics, even under Games."""
from collections import defaultdict
from hashlib import sha256
import json
import re
import sqlite3

from pass4 import guard,root
for src in ('readback-fourth',):
    for line in (root/src/'refs.tsv').read_text().splitlines():
        ix,_,_,platform = line.split('\t')
        if platform=='Kickstarter':
            for row in map(json.loads,(root/src/f'{ix}.ndjson').open()):
                guard.add(row[0] if isinstance(row,list) else row['native_id'])
for pattern in ('pass5-*.ndjson','broad5-*.ndjson','more5-*.ndjson'):
    for path in root.glob(pattern):
        for row in map(json.loads,path.open()):
            guard.add(row[0])

# Generic 'board game', 'dice' and 'tabletop' alone do not describe the offer.
hold = re.compile(r'(?i)\b(?:3d\s+print\w*|stl\s+files?|magic\s+system|warhammer\w*|gamemaster|role[\s-]*play\w*|t\s*t\s*rpg|rpg\w*|game\s+master|sandbox|dungeon\w*|d\s*&\s*d|dnd|hex\w*|campaigns?|adventures?|world\s*build\w*|cartograph\w*|maps?|regional|explor\w*|narrative|story\s*tell\w*|fantasy|lore|quests?|treasure|rulebooks?|pathfinder|osr|miniatures?|pen\s+and\s+paper|roll\s*20|foundry|solo\s+play|system\s+agnostic|tile\s+placement|d20|5e|fight\s+monsters|terrain|table\s*top\s+simulator|illustrated\s+world|character\s+(?:generation|creation|sheets?))\b|桌遊|桌游|六角格|テーブルトーク')

rules = {
    'defined card mechanism':r"\b(?:trick[ -]taking\s+(?:card\s+)?game|(?:competitive\s+)?shedding\s+card\s+game|(?:fast[ -]paced\s+)?word\s+(?:association|guessing|building)\s+(?:party\s+|card\s+)?game|(?:fill[ -]in[ -]the[ -]blank|matching\s+pairs|set\s+collection)\s+(?:party\s+|card\s+)?game|(?:adult\s+)?drinking\s+(?:card\s+|party\s+)?game|(?:family\s+|music\s+|movie\s+|pub\s+|sports\s+|history\s+)?trivia\s+(?:party\s+|card\s+|board\s+)?game|playing\s+card\s+deck\s+(?:with|featuring|designed)|(?:52|54)\s+(?:custom\s+|poker.sized\s+|hand.drawn\s+)?playing\s+cards|(?:poker|bridge)\s+size(?:d)?\s+playing\s+cards|a\s+(?:premium|custom|bespoke|traditional|standard)\s+deck\s+of\s+playing\s+cards|(?:tournament|casino)\s+poker\s+chips)\b",
    'defined game on screen':r'\b(?:side[ -]scrolling\s+platformer|2d\s+(?:precision\s+|pixel.art\s+|puzzle\s+)?platformer|3d\s+platformer|tower.defense\s+(?:video\s+|pc\s+|mobile\s+)?game|(?:rhythm|racing|soccer)\s+(?:video\s+|pc\s+|mobile\s+)?game|(?:rhythm|racing)\s+simulator|(?:virtual|realistic)\s+(?:flight|truck|car\s+driving)\s+simulator|shoot\s+.em\s+up|point\s+and\s+click\s+puzzle\s+game|match[ -]3\s+(?:mobile\s+|puzzle\s+)?game|(?:sudoku|solitaire)\s+(?:app|game)\b)',
    'physical puzzle or precision game':r'\b(?:\d{2,5}[ -]piece\s+(?:wooden\s+)?jigsaw\s+puzzles?|(?:chess|checkers)\s+(?:board\s+|piece\s+)?set|hand.carved\s+chess\s+pieces|(?:wooden|plastic)\s+jigsaw\s+puzzles?|(?:mechanical|magnetic)\s+(?:puzzle\s+box|puzzle\s+cube)|(?:yard|lawn|outdoor)\s+game\s+of\s+(?:throwing|tossing|skill|catching)|(?:ping\s+pong|table\s+tennis)\s+(?:game|table|paddles)|(?:magnetic|portable|electronic)\s+(?:dartboard|backgammon)|(?:portable|outdoor|professional)\s+cornhole\b)'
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
            if basis=='defined game on screen' and not (category.endswith('/video games') or platformer.search(txt)):
                continue
            if (hit:=rule.search(pitch)) or (len(pitch.split())>=10 and (hit:=rule.search(title)) and re.search(r'(?i)\b(?:game|puzzle|card\w*|chess|deck|players?|simulator|platformer)\b',pitch)):
                matches[i]=(ar,ix,day,title,pitch,category,basis,hit.group())
                break
    batches,audit=defaultdict(list),defaultdict(list)
    for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
        if i in held or i not in matches:continue
        ar,ix,day,title,pitch,category,basis,proof=matches[i]
        batches['games5-early' if date[:4]<='2018' else 'games5-later'].append([i,date,ar,ix,url,day,title,category,basis,proof,src,index])
        audit[basis].append([sha256(str(i).encode()).hexdigest()[:14],i,title,proof,pitch])
for name,rows in batches.items():
    (root/(name+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
(root/'games5-audit.json').write_text(json.dumps({tag:sorted(rows)[:27] for tag,rows in audit.items()},ensure_ascii=False))
print({name:len(rows) for name,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()})
