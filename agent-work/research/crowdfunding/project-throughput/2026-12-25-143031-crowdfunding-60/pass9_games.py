"""Look for well-specified games with non-RPG mechanics, even under Games."""
from collections import defaultdict
from hashlib import sha256
import json
import re
import sqlite3

from pass4 import guard,root
for src in ('readback-fourth','readback-fifth','readback-sixth','readback-seventh','readback-eighth'):
    for line in (root/src/'refs.tsv').read_text().splitlines():
        ix,_,_,platform = line.split('\t')
        if platform=='Kickstarter':
            for row in map(json.loads,(root/src/f'{ix}.ndjson').open()):
                guard.add(row[0] if isinstance(row,list) else row['native_id'])
for pattern in ('pass5-*.ndjson','broad5-*.ndjson','more5-*.ndjson','pass6-*.ndjson','action6-*.ndjson','stock9-*.ndjson'):
    for path in root.glob(pattern):
        for row in map(json.loads,path.open()):
            guard.add(row[0])

# Generic 'board game', 'dice' and 'tabletop' alone do not describe the offer.
hold = re.compile(r'(?i)\b(?:3d\s+print\w*|stl\s+files?|magic\s+system|warhammer\w*|gamemaster|role[\s-]*play\w*|t\s*t\s*rpg|rpg\w*|game\s+master|sandbox|dungeon\w*|d\s*&\s*d|dnd|hex\w*|campaigns?|adventures?|world\s*build\w*|cartograph\w*|maps?|regional|explor\w*|narrative|story\s*tell\w*|fantasy|lore|quests?|treasure|rulebooks?|pathfinder|osr|miniatures?|pen\s+and\s+paper|roll\s*20|foundry|solo\s+play|system\s+agnostic|tile\s+placement|d20|5e|fight\s+monsters|terrain|table\s*top\s+simulator|illustrated\s+world|character\s+(?:generation|creation|sheets?))\b|桌遊|桌游|六角格|テーブルトーク')

rules = {
    'clearly specified conventional cards':r"\b(?:poker\s+size(?:d)?\s+deck|52\s+(?:illustrated\s+|unique\s+|hand.drawn\s+|custom\s+)?cards\s+(?:and|plus|with)\s+(?:two|2|four|4)\s+(?:illustrated\s+|custom\s+)?jokers|(?:each|all)\s+(?:of\s+the\s+)?(?:four|4)\s+(?:traditional\s+|standard\s+)?suits|(?:hearts|diamonds),?\s+(?:diamonds|spades|clubs),?\s+(?:diamonds|spades|clubs|hearts),?\s+(?:and\s+)?(?:spades|clubs|hearts)|(?:standard|traditional|conventional)\s+(?:playing.cards|poker.deck)|deck\s+of\s+(?:cards|playing.cards)\s+(?:for\s+(?:magicians|cardistry|poker|magic\s+tricks)|printed\s+by\s+(?:uspc|uspcc))|playing\s+cards?\s+for\s+(?:magicians|cardists|cardistry|poker|magic\s+tricks)|(?:cardistry|poker|magician.s)\s+(?:playing\s+)?deck)\b",
    'fixed deduction, guessing or everyday operation':r"\b(?:(?:fast.paced\s+)?(?:advertising|marketing|spelling|vocabulary|livestock\s+management|restaurant\s+management|football\s+management|arithmetic|mathematics)\s+(?:card|party|board|dice)\s+game|(?:music|movie|movie\s+quotes|sports|football|baseball|history|science)\s+(?:themed\s+)?(?:quiz|trivia)\s+(?:cards?|challenge|competition|game)|trivia\s+questions\s+about\s+(?:history|music|movies|sports|baseball|football)|(?:guess|guessing)\s+(?:the\s+)?(?:company\s+logos|song\s+titles|movie\s+quotes|famous\s+songs)|(?:memorize|memorise|match|guess)\s+(?:pairs\s+of\s+animals|multiplication\s+tables|musical\s+instruments|international\s+flags)|(?:scrabble.like|boggle.like)\s+(?:word\s+)?game|(?:party|card|board)\s+game\s+(?:dedicated\s+to|based\s+on|about|teaching)\s+(?:baking|dental\s+health|knitting|bird\s+watching|floral\s+arrangement|exercising|learning\s+chess|growing\s+vegetables|manag\w+\s+a\s+restaurant))\b",
    'mechanical sport or training device':r"\b(?:(?:rebounder|ball\s+return)\s+for\s+(?:tennis|soccer|basketball)|(?:outdoor|portable|miniature|retractable)\s+(?:table\s+tennis\s+net|ping\s+pong\s+net|badminton\s+net|badminton\s+set)|(?:basketball|football|soccer|tennis|baseball|softball)\s+(?:training\s+device|training\s+equipment|practice\s+net|pitching\s+machine)|(?:a|the|our)\s+(?:outdoor|indoor|wooden|portable|competitive)\s+(?:ring\s+toss|bean\s+bag\s+toss|cornhole\s+game|beanbag\s+toss)|(?:traditional|wooden|portable)\s+(?:croquet\s+set|horseshoes\s+set|table\s+tennis\s+set|volleyball\s+set))\b"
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
            if (hit:=rule.search(pitch)) or (len(pitch.split())>=10 and (hit:=rule.search(title)) and re.search(r'(?i)\b(?:game|puzzle|card\w*|chess|deck|players?|simulator|equipment|net|toss)\b',pitch)):
                matches[i]=(ar,ix,day,title,pitch,category,basis,hit.group())
                break
    batches,audit=defaultdict(list),defaultdict(list)
    for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
        if i in held or i not in matches or i in {487279375,262163491,437879518,1094364769,413735437}:continue
        ar,ix,day,title,pitch,category,basis,proof=matches[i]
        batches['games9-early' if date[:4]<='2018' else 'games9-later'].append([i,date,ar,ix,url,day,title,category,basis,proof,src,index])
        audit[basis].append([sha256(str(i).encode()).hexdigest()[:14],i,title,proof,pitch])
for name,rows in batches.items():
    (root/(name+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
(root/'games9-audit.json').write_text(json.dumps({tag:sorted(rows)[:27] for tag,rows in audit.items()},ensure_ascii=False))
print({name:len(rows) for name,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()})
