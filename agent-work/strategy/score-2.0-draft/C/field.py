"""One fixed cohort per task. No participant-level records in Git."""
import csv
from collections import Counter,defaultdict
from statistics import mean
from math import isfinite

def variants(k):
    if k=='C06.2':return ('panel','widgets')
    if k.startswith('C04'):return ('old','peer')
    return ('task',)

def collect(file):
    groups=defaultdict(list)
    seen=set()
    with open(file,encoding='utf-8-sig',newline='') as f:
        for r in csv.DictReader(f):
            k,v,p,d,x=(r[a].strip() for a in ('id','variant','person','device','outcome'))
            key=k,v,p
            if (k not in {f'C0{i}.{j}' for i in [1,3,4,6] for j in range(1,6)}
                or v not in variants(k) or d not in ('pc','phone') or not p or key in seen
                or not r['source'].strip()):raise ValueError(key)
            seen.add(key)
            if k.startswith('C04'):
                if x not in ('win','tie','loss') or r['order'] not in ('first','second'):raise ValueError(key)
            else:
                if x not in ('0','1'):raise ValueError(key)
                if k=='C06.5':
                    if r['order'] not in ('5','100'):raise ValueError(key)
                    if x=='1':
                        a,b=map(float,(r['seconds5'],r['seconds100']))
                        if not all(isfinite(z) and z>0 for z in [a,b]):raise ValueError(key)
                        x=str(int(max(a,b)<=120 and b<=1.2*a))
            groups[k,v,d].append((x,r['order']))
    rows=[];report=[]
    for i in [1,3,4,6]:
        for j in range(1,6):
            k=f'C0{i}.{j}'
            rates=[]
            for v in variants(k):
                cells=[groups[k,v,d] for d in ('pc','phone')]
                if any(len(c)>15 for c in cells):raise ValueError((k,v,'cohort'))
                if k=='C06.2':
                    value=None
                    if all(len(c)==15 for c in cells):
                        value=min(1.,sum(x=='1' for c in cells for x,_ in c)/27)
                    rows.append(dict(id=k,fact=k+'/'+v,weight=.5,value=value,evidence='field.csv#'+k+'/'+v))
                if any(len(c)!=15 for c in cells):continue
                if i==4 or k=='C06.5':
                    orders=Counter(order for c in cells for _,order in c)
                    if sorted(orders.values())!=[15,15]:raise ValueError((k,v,'order'))
                for d,c in zip(('pc','phone'),cells):
                    n=Counter(x for x,_ in c)
                    rate=(n['win']+.5*n['tie'])/15 if i==4 else n['1']/15
                    report.append((k,v,d,dict(n),rate))
                    rates.append(rate)
            if k=='C06.2':continue
            target=.70 if i==4 else .95 if i==3 or (i==1 and j>1) else .90
            value=None
            if len(rates)==2*len(variants(k)):
                value=min(1.,mean(rates)/target)
                report.append((k,'range',min(rates),max(rates),5*value))
            rows.append(dict(id=k,fact=k+'/cohort',weight=1,value=value,evidence='field.csv#'+k))
    return rows,report
