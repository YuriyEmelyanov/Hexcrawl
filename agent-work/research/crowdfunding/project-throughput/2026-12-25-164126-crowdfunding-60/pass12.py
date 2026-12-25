"""Campaign text witness for specific funded objects and named real-world functions."""
from pass11 import guard, root, HOLD, MIX, sensitive, ambig
from collections import defaultdict
from hashlib import sha256
import json,re,sqlite3
from pathlib import Path
for line in (root/'readback-eleventh/refs.tsv').read_text().splitlines():
    ix,_,_,platform,*_=line.split('\t')
    if platform=='Kickstarter':
        for row in map(json.loads,(root/'readback-eleventh'/f'{ix}.ndjson').open()):
            guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
manual_hold={1978899161,1987359539,1515661470,1972778854,2143162537}
def norm(s): return ' '.join(re.findall(r"[^\W_]+",s.casefold()))
patterns={tag:re.compile(r'\b(?:'+'|'.join(sorted((re.escape(v) for v in words.split(', ')),key=len,reverse=True))+r')\b') for tag,words in json.loads((root/'pass12_rules.json').read_text()).items()}
risk=re.compile(r'(?i)\b(?:games?|gaming|screens? for (?:games?|gaming)|interactive|cthulhu|mythos|world building|table games?|campaign world|city generator|quests?|fan (?:art|project|film)|minis|playable|bestiaries|boardgame\w*)\b')
delivery=re.compile(r'\b(?:directed|starring|story|show|fund|help|support|film|production|screening|documentary|animated|animation|mystery|horror|comedy|drama|episode|premiere|trailer|filming|movie|project|creating)\b')
publish=re.compile(r'\b(?:pages|copies|publish\w*|illustrat\w*|narrat\w*|about|teaches|follows|story|through|chronicles|tells|writ\w*|photograph\w*|author|print\w*|literary|book|memoir)\b')
prod=re.compile(r'\b(?:our|my|a|an|we|this|new|made|first|handmade|handcrafted|designed|develop\w*|produce\w*|buy|create|sell|product|durable|help|launch|fund\w*|building|introducing|allows|via|device|craft\w*|available|sustainable|for your|you can)\b')
service=re.compile(r'\b(?:an app|the app|application|website|online|service|tool|software|community|platform|an easy way)\b')
def main():
    matches,held=defaultdict(list),set()
    with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
        for i,ar,ix,day,t,p,c in db.execute('select * from witness'):
            if i in guard: continue
            txt=t+' '+p
            if MIX.search(txt) or ambig.search(txt) or sensitive.search(txt) or HOLD.search(txt) or risk.search(txt):
                held.add(i);continue
            pp,tt=norm(p),norm(t)
            if len(pp.split())<7 or tt==pp:continue
            for tag,rule in patterns.items():
                m=rule.search(pp)
                t_match=rule.search(tt)
                if not m and not t_match:continue
                if not m and len(pp.split())<12:continue
                op=service if tag.startswith('concrete hosted') else delivery if tag.startswith('fixed film') else publish if tag=='written work' else prod
                context=pp[:m.start()]+' '+pp[m.end():] if m else pp
                if not op.search(context):continue
                if not m and tag not in ('written work','fixed film presentation'):continue
                if tag in ('written work','fixed film presentation'):
                    # The exact format should be in the pitch as well, or have a characteristic production cue.
                    if not m and not re.search(r'\b(?:shooting|starring|directed|editing|writing|pages|print run|published)\b',pp): continue
                matches[i].append((ar,ix,day,t,p,c,tag,(m or t_match).group()))
                break
        parts,audit=defaultdict(list),defaultdict(list)
        for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
            if i in held or i in manual_hold or protected or i not in matches:continue
            ar,ix,day,t,p,c,tag,proof=matches[i][0]
            key='early' if date[:4]<='2018' else 'later'
            parts[key].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
            audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
    for key,rows in parts.items():
        (root/('pass12-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
    (root/'pass12-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
    print({name:len(rows) for name,rows in parts.items()},{tag:len(rows) for tag,rows in audit.items()})
if __name__=='__main__':main()
