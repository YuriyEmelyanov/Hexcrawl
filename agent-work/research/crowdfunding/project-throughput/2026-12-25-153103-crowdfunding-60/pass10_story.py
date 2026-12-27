"""Find specifically described archived creator offers, guard native IDs and mixed scope."""
from collections import defaultdict, Counter
from hashlib import sha256
import json,re,sqlite3
from pass4 import guard, HOLD, MIX, root

for folder in ('readback-fourth','readback-fifth','readback-sixth','readback-seventh','readback-eighth','readback-ninth'):
    for line in (root/folder/'refs.tsv').read_text().splitlines():
        ix,_,_,platform,*_=line.split('\t')
        if platform=='Kickstarter':
            for row in map(json.loads,(root/folder/f'{ix}.ndjson').open()):
                guard.add(row[0] if isinstance(row,list) else row['native_id'])

def norm(value):
    return ' '.join(re.findall(r"[^\W_]+",value.casefold()))


for stage in ('stock10-early','stock10-later'):
    for row in map(json.loads,(root/(stage+'.ndjson')).open()):
        guard.add(row[0])
groups=[(tag,set(cats.split('|')),re.compile(expr)) for tag,(cats,expr) in json.loads((root/'pass10_story_patterns.json').read_text()).items()]
ambig=re.compile(r'(?i)\b(?:role[\s-]*play\w*|ttrpg|rpg\w*|game\s+master|sandbox|dungeon\w*|d\s*&\s*d|dnd|hex\w*|hexcrawl|adventure\w*|world\s*build\w*|cartograph\w*|maps?|regional\s+explor\w*|campaign\s+(?:setting|mode|system|rule\w*)|narrative\s+(?:game|system|mechanic\w*)|fantasy|lore|quests?|treasure|rulebooks?|pathfinder|osr|miniatures?|pen\s+and\s+paper|roll\s*20|foundry|solo\s+play|system\s+agnostic|tile\s+placement|d20|5e|terrain|stl\s+files?|3d\s+print\w*|character\s+(?:generation|creation|sheets?)|fan\s+film|fandom|cosplay|jeu de r[ôo]les?|jeux? de soci[ée]t[ée]|rollenspiel\w*|brettspiel\w*|juegos? de rol|mapas?|gioco di ruolo|gioco da tavolo|rollenspiel|karteneditor|kartograph\w*|r[ôo]liste\w*|cartes? hexagonales?|sc[ée]narios? de jeu|interactive\s+(?:story|film))\b|桌遊|桌游|六角格|テーブルトーク')
preamble=r'\b(?:a|an|our|my|this|the|new|first|handmade|handcrafted|custom|premium|reusable|portable|build|building|fund|launch|produce|make|introducing|develop|designed|create|creating|open|opening|serve|serving|growing|financer|créer|réaliser|mon|notre|produire|crear|nuestro|nuestra|grabar|financiar|hacer|presentamos|mein|unser|unterstützen|produrre|nostro|finanziare)\b'
purpose=re.compile(preamble)
def main():
    matches,held={},set()
    with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
        for i,ar,ix,day,title,pitch,category,protected in db.execute('select w.*,p.protected from witness w join project p on p.id=w.id'):
            if i in guard: continue
            txt=title+' '+pitch
            if MIX.search(txt) or ambig.search(txt):
                held.add(i);continue
            if i in matches:continue
            cat=category.split('/')[0].replace('%20',' ')
            t,p=norm(title),norm(pitch)
            if t==p or len(p.split())<6:continue
            for tag,cats,rule in groups:
                if cat not in cats:continue
                if not tag.startswith('specified physical') and (protected or HOLD.search(txt)):continue
                if tag.startswith('specified physical') and re.search(r'(?i)\b(?:puzzle book|story puzzle|fantasy|game expansion|game accessory|tabletop accessory)\b',txt): continue
                if len(p.split())<10:continue
                if tag.startswith('fixed filmed'):
                    if not re.search(r'\b(?:film|filmmakers?|film festival|movie|documentary|filmed|short film|cinema|stage|theat(?:er|re)|dance|cast|web series|performance)\b',t+' '+p):continue
                terms={m.group() for m in rule.finditer(p)}
                same=sorted(terms & {m.group() for m in rule.finditer(t)})
                if not terms:continue
                if terms <= {'help us shoot','fund the editing','fund my recording','fund our recording'} and not same:continue
                directly_named=[m.group() for m in rule.finditer(p) if purpose.search(p[max(0,m.start()-38):m.start()])]
                if not same and not (directly_named and len(p.split())>=10) and not re.search(r"\b(?:our|my|this|film|performance|concert|studio|funding|finish|fund|help|make|kitchen|cooking|cleaning|device|machine|in production)\b",p):continue
                if tag.startswith('discrete') and re.search(r'\b(?:fantasy|lore|maps?|game|world building|role|creature|worlds|interactive|adventure|zine|fan\s+adaptation|bestiary|rpg|quests?|monsters?|cosplay)\b',t+' '+p):continue
                matches[i]=(ar,ix,day,title,pitch,category,tag,' | '.join(same or sorted(set(directly_named)) or sorted(terms)))
                break
        batches,audit=defaultdict(list),defaultdict(list)
        for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
            if i in held or i not in matches:continue
            ar,ix,day,title,pitch,cat,tag,proof=matches[i]
            name='story10-early' if date[:4]<='2018' else 'story10-later'
            batches[name].append([i,date,ar,ix,url,day,title,cat,tag,proof,src,index])
            audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,title,proof,pitch])
    for name,rows in batches.items():
        (root/(name+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
    (root/'story10-audit.json').write_text(json.dumps({tag:sorted(rows)[:20] for tag,rows in audit.items()},ensure_ascii=False))
    print({name:len(rows) for name,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()})
if __name__=='__main__':main()
