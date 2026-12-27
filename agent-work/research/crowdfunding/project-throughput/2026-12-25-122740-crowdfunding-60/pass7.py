"""Archived author-purpose matching with platform-specific game delivery evidence."""
from collections import defaultdict, Counter
from hashlib import sha256
import json,re,sqlite3
from pass4 import guard,HOLD,MIX,BOOK_HOLD,root

for folder in ('readback-fourth','readback-fifth','readback-sixth'):
    for line in (root/folder/'refs.tsv').read_text().splitlines():
        ix,_,_,platform,*_=line.split('\t')
        if platform=='Kickstarter':
            for row in map(json.loads,(root/folder/f'{ix}.ndjson').open()):
                guard.add(row[0] if isinstance(row,list) else row['native_id'])

def norm(value):
    return ' '.join(re.findall(r"[^\W_]+",value.casefold()))

screen=r'\b(?:video game|computer game|indie game|mobile game|pc game|3d platformer|2d platformer|a platformer|first person shooter|third person shooter|twin stick shooter|arcade shooter|a sidescroller|arcade racing|action puzzle game|tower defense game|pixel art game|metroidvania|turn based video game|point and click game|a visual novel|visual novel game|puzzle video game|visual novel|top down shooter|real time strategy game|multiplayer game|survival horror game|a rhythm game|a puzzle game|flight simulator|game demo|playable demo|game soundtrack)\b'
screen=re.compile(screen)
bad=re.compile(r'(?i)\b(?:table[\s-]*top|ttrpg|pen\s+and\s+paper|dungeons?\s*(?:&|and)\s*dragons|d\s*&\s*d|pathfinder|roll\s*20|foundry\s+vtt|game\s+master|dnd|hexcrawl|hex\s*(?:map|grid)|cartograph\w*|map\s*(?:editor|maker|tool|generator|design)|zine\s*quest|campaign\s+setting|physical\s+(?:game|edition)|print\s*and\s*play|miniatures?|stl\s+files?|conversion\s+kit|pdf\s+rules|printable\s+(?:game|maps?|rules)|wargam\w*)\b|桌遊|桌游|六角格|テーブルトーク')
ambig=re.compile(r'(?i)\b(?:fantasy|lore|maps?|games?|gamers?|sandbox|terrain|quest|worldbuilding|cosplay|interactive\s+(?:story|narrative)|adventure\s+module)\b')
rules=[(key,set(cats.split(',')),re.compile(reg)) for key,(cats,reg) in json.loads((root/'pass7_patterns.json').read_text()).items()]
matches,held={},set()

with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    for i,ar,ix,day,title,pitch,category,protected in db.execute('select w.*,p.protected from witness w join project p on p.id=w.id'):
        if i in guard: continue
        txt=title+' '+pitch
        if bad.search(txt) or MIX.search(txt):
            held.add(i);continue
        if i in matches:continue
        cat=category.split('/')[0].replace('%20',' ')
        t,p=norm(title),norm(pitch)
        if t==p or len(p.split())<8:continue
        for tag,cats,rule in rules:
            if cat not in cats:continue
            if tag.startswith('digital game'):
                a=screen.search(p) or screen.search(t)
                m=rule.search(p)
                if not a or not m:continue
                proof=a.group()+' | '+m.group()
            else:
                if protected or HOLD.search(txt) or ambig.search(txt):continue
                if tag.startswith('printing') and BOOK_HOLD.search(txt):continue
                m=rule.search(p)
                if not m:continue
                proof=m.group()
            matches[i]=(ar,ix,day,title,pitch,category,tag,proof)
            break
    out,audit=defaultdict(list),defaultdict(list)
    for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
        if i in held or i not in matches or i in {352725400,1989283291,1380098918,2029793453,326121266,1526515563}:continue
        ar,ix,day,title,pitch,cat,tag,proof=matches[i]
        name='pass7-early' if date[:4]<='2018' else 'pass7-later'
        out[name].append([i,date,ar,ix,url,day,title,cat,tag,proof,src,index])
        audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,title,proof,pitch])
for name,rows in out.items():
    (root/(name+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
(root/'pass7-audit.json').write_text(json.dumps({tag:sorted(rows)[:24] for tag,rows in audit.items()},ensure_ascii=False))
print({name:len(rows) for name,rows in out.items()},{tag:len(rows) for tag,rows in audit.items()})
