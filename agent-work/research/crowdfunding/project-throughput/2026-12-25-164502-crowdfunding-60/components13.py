"""Find high-volume candidate phrases for evidence-rule authoring; counts are not decisions."""
import sys,sqlite3,re,json
from collections import Counter, defaultdict
from pass11 import guard, root, HOLD, MIX, sensitive, ambig
for folder in ('readback-eleventh','readback-twelfth'):
    for line in (root/folder/'refs.tsv').read_text().splitlines():
        ix,_,_,platform,*_=line.split('\t')
        if platform=='Kickstarter':
            for row in map(json.loads,(root/folder/f'{ix}.ndjson').open()):
                guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
stop=set('the a an and of i with for to in by on it s b is we you your my our their new one project help campaign are as at more this that can be all have has but us will from making make get out into not full unique first world most about want some up me our so which how very better no if create bring need order would could like designed using people than way who only products product what then when just own really also them these support crowdfunding idea company based ll ve doing best most good never even small little been over off back high easy start every very life their much now years year'.split())
def counts():
 db=sqlite3.connect(root/'stocked-residual.sqlite')
 select="""select w.id,w.title,w.pitch,w.category from witness w join project p on p.id=w.id where not p.protected and p.utc < '2019' order by w.id,length(w.pitch) desc"""
 seen=set()
 c=defaultdict(Counter)
 for i,t,p,cat in db.execute(select):
     if i in seen or i in guard:continue
     seen.add(i)
     txt=t+' '+p
     if MIX.search(txt) or ambig.search(txt) or sensitive.search(txt) or HOLD.search(txt): continue
     words=re.findall(r"[^\W\d_]+",p.lower())
     if len(words)<7:continue
     pairs={a+' '+b for a,b in zip(words,words[1:]) if a not in stop and b not in stop and len(a)>2 and len(b)>2}
     c[cat.split('/')[0]].update(pairs)
 for k,cc in sorted(c.items(),key=lambda x:sum(x[1].values()),reverse=True)[:22]:
     print(k, ' / '.join(f'{term}:{n}' for term,n in cc.most_common(30)))
if __name__=='__main__': counts()
