"""Reconcile published local ledgers without adding any previously counted project."""
from pathlib import Path
from collections import Counter, defaultdict
import gzip,json, sys

p=Path(__file__).parent
rows={}
rules={}
historical=set()
seen=set()
counters=defaultdict(Counter)
excluded={r['native_id'] for r in json.loads((p/'kickstarter-cutoff.json').read_text())['exclude_from_all_sprint_counts']}
prefix=['ks-db','ks-more','ks-apr2026','ks-late','ks-rewards','ks-format','ks-profile','ks-updates','ks-language']
for s in prefix:
    for source in sorted(p.glob(s+'-*.tsv.gz')):
        y=int(source.name.rsplit('-',1)[1][:4])
        with gzip.open(source,'rt') as f:
            for l in f:
                k,v,*_=l.rstrip().split('\t');k=int(k)
                if k in excluded:continue
                if k in rows:assert rows[k]==y,(source,k,rows[k],y)
                rows[k]=y
                seen.add(k)
                if v.startswith('U'):continue
                assert k not in rules,(source,k,rules.get(k),v)
                rules[k]=v
                if v.startswith('H:'):historical.add(k)
manual=p/'published-manual-ks.json'
for k,v in json.loads(manual.read_text()).items():
    k=int(k)
    assert k in rows and k not in rules
    rules[k]='H:manual' if v else 'M:manual'
    if v:historical.add(k)
for story in sorted(p.glob('story*-final.json')):
    for x in json.loads(story.read_text()):
        k=x['native_id'];v=x['status']
        if not v.startswith('W:'):continue
        assert k in rows and k not in rules
        rules[k]=v
for k in rows:
    y=rows[k]
    counters[y]['observed_unique']+=1
    if k in rules:
        counters[y]['reviewed_unique']+=1
        counters[y]['historical_carried']+=k in historical
for y,d in counters.items():
    d['new_reviewed_unique']=d['reviewed_unique']-d['historical_carried']
    d['unresolved_unique']=d['observed_unique']-d['reviewed_unique']
result={'years':{y:dict(d) for y,d in sorted(counters.items())},'observed':len(rows),'reviewed':len(rules),'historical':len(historical),'new':len(rules)-len(historical),'unresolved':len(rows)-len(rules),'excluded_post_cutoff_observed':len(excluded)}
(p/'verified-kickstarter-totals.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
print(result)
