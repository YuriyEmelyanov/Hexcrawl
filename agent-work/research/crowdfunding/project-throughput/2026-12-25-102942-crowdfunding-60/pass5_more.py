"""Screen on specific producer-described offerings with cross-witness holds."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
import re
import sqlite3

from pass4 import guard,HOLD,MIX,root
for src in ('readback-fourth',):
    for line in (root/src/'refs.tsv').read_text().splitlines():
        ix,_,_,platform = line.split('\t')
        if platform=='Kickstarter':
            for row in map(json.loads,(root/src/f'{ix}.ndjson').open()):
                guard.add(row[0] if isinstance(row,list) else row['native_id'])
for file in sorted(list(root.glob('pass5-*.ndjson')) + list(root.glob('broad5-*.ndjson'))):
    for row in map(json.loads,file.open()):
        guard.add(row[0])

def normalize(s):
    return ' '.join(re.findall(r"[^\W_]+",s.casefold()))

groups=[]
for basis,(cats,terms) in json.loads((root/'pass5_more_terms.json').read_text()).items():
    terms=sorted(set(terms.split(', ')),key=lambda s:(-len(s),s))
    groups.append((basis,set(cats.split(',')),re.compile(r'\b(?:'+'|'.join(re.escape(term) for term in terms)+r')\b')))
hold=re.compile(r'(?i)\b(?:gaming|games?|gamers?|fantasy|lore|maps?|role\s*play\w*|terrain\s+tiles?|lord\s+of\s+the\s+rings|world\s+building|gamified|cosplay|interactive\s+(?:film|story)|collectible\s+cards?|play\s+mats?|for\s+gamers|using\s+game\s+mechanics|bonus\s*(?:game|map|rules|scenario)|alternate\s+reality|table\s*top|deck\s+of\s+cards)\b|桌遊|桌游|六角格|テーブルトーク')
purpose=re.compile(r'\b(?:we|i|our|my|this|through|made|help|make|creating|bringing|fund|launch|produce|creating|building|introducing|developing|designed|designed|allow|choose|perfect|combines|wireless|with|for)\b')
def main():
    matches,held={},set()
    with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
        for i,ar,ix,day,title,pitch,category in db.execute('select w.* from witness w join project p on p.id=w.id where not p.protected'):
            if i in guard: continue
            txt=title+' '+pitch
            if HOLD.search(txt) or MIX.search(txt) or hold.search(txt):
                held.add(i)
                continue
            if i in matches: continue
            cat=category.split('/')[0].replace('%20',' ')
            p=normalize(pitch)
            if len(p.split())<6:continue
            t=normalize(title)
            for tag,cats,rule in groups:
                if cat not in cats:continue
                terms={m.group() for m in rule.finditer(p)}
                same=sorted(terms & {m.group() for m in rule.finditer(t)})
                if not terms or t == p:continue
                if tag.startswith('concrete print') and re.search(r'\b(?:worlds?|mythos|quests?|wizards?|dragons?|rpg|game|fantasy|interactive|bestiary|demon\w*|magic|maps?|lore|zine|adventures?|comic book)\b',t+' '+p):continue
                if not same and not (purpose.search(p) and (len(p.split())>=9) and (len(terms)>1 or len(p.split())>=13)):
                    continue
                matches[i]=(ar,ix,day,title,pitch,category,tag,' | '.join(same or sorted(terms)))
                break
        batches,audit=defaultdict(list),defaultdict(list)
        for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
            if i in held or i not in matches or i in {72923567,813149666,14866229,1258579796}:continue
            ar,ix,day,title,pitch,cat,tag,proof=matches[i]
            name='more5-early' if date[:4]<='2018' else 'more5-later'
            batches[name].append([i,date,ar,ix,url,day,title,cat,tag,proof,src,index])
            audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,title,proof,pitch])
    for name,rows in batches.items():
        (root/(name+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
    (root/'more5-audit.json').write_text(json.dumps({tag:sorted(rows)[:27] for tag,rows in audit.items()},ensure_ascii=False))
    print({name:len(rows) for name,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()})
if __name__=='__main__':main()
