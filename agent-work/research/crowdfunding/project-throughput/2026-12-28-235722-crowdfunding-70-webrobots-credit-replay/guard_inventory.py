from datetime import datetime, timezone
from pathlib import Path
import collections, gzip, json, sqlite3, sys
w=Path('batch70')
base='agent-work/research/crowdfunding/project-throughput/'
def rel(r):return w/r.replace('/','__')
def read(g):
    return json.loads(gzip.open(g,'rt').read() if g.suffix=='.gz' else g.read_text())
def rows(f):
    v=gzip.open(f,'rt').read() if f.suffix=='.gz' else f.read_text()
    if 'ndjson' in f.name:return [json.loads(l) for l in v.splitlines() if l.strip()]
    return json.loads(v)
a=read(next(w.glob('*175700*coverage-reconciliation*')))
reconcile=read(next(w.glob('*original-2026-cutoff-reconciliation*manifest*')))
exclude={int(x['native_id']) for x in reconcile['exclude_from_all_sprint_counts']}
observed=set()
prior=set()
source_counts={}
def add(f,ids):
    ids=set(ids)-exclude
    source_counts[str(f)]=len(ids-prior)
    prior.update(ids)
for f in w.glob('*ks-*.tsv.gz'):
    items=[s.rstrip().split('\t') for s in gzip.open(f,'rt') if s.strip()]
    observed.update(int(i[0]) for i in items)
    add(f,[int(i[0]) for i in items if not i[1].startswith('U')])
print("reviewed and observed, original named registries",len(prior),len(observed-exclude))
for f in w.glob('*story*-final.json*'):
    if f.name.endswith('.b64'):continue
    d=read(f)
    add(f,[int(x['native_id']) for x in d if x['status'].startswith('W:')])
f=rel(base+'published-manual-ks.json')
add(f,(int(k) for k in read(f)))
print('after extra story and manual',len(prior))
for r in a['historical_paths']:
    f=rel(r)
    if f.name.endswith('run-native-decisions-by-platform.json') and f.exists():
        d=read(f)
        add(f,[int(i.split(':')[1]) for i in d['keys'] if i.startswith('Kickstarter:')])
print('after December legacy replay maps',len(prior))
for f in w.glob('*085250*legacy-credited-native.json.gz'):
    add(f,read(f))
print('after 58k cache',len(prior))
for f in [ *w.glob('credit-chunk-*.json'), *w.glob('credit-ledger-chunk-*.json')]:
    for path,ids in read(f):
        add(path,ids)
print('after credit summary chunks',len(prior))
for f in w.glob('*language-ledger.tsv.gz'):
    add(f,[int(l.split('\t',1)[0]) for l in gzip.open(f,'rt') if l.split('\t',1)[0].isdigit()])
audit=read(next(w.glob('*232624*source-audit*')))
extra=read(w/'additional-credit-ref-list.json')
hosted=[str(x).removeprefix('batch70/').replace('__','/') for x in w.glob('*232624*decisions-*.ndjson')]
for r in set(extra+audit['later_credits_refs']+audit['previous_hosted_decision_refs']+hosted):
    f=rel(r)
    if not f.exists() or 'decisions' not in f.name:continue
    a=rows(f)
    if isinstance(a,dict): a=a.get('decisions',a.get('rows',[]))
    def ks_id(x):
        if isinstance(x,list):return x[0]
        if x.get('platform','Kickstarter')!='Kickstarter':return None
        return x.get('native_id',x.get('project_id',x.get('id')))
    add(f,[int(j) for i in a if (j:=ks_id(i)) is not None and str(j).isdigit()])
print("before early WARC sources",len(prior))
for f in sorted(w.glob("*2026-12-20*ledger.json*")):
    if f.name.endswith(".b64"):continue
    values=read(f)
    if isinstance(values,dict):values=values.get("decisions",values.get("rows",[]))
    ids=[]
    for r in values:
        if isinstance(r,list):
            if len(r)>2 and isinstance(r[0],int) and 2010<=r[0]<=2026 and isinstance(r[1],int) and isinstance(r[2],str) and not r[2].startswith("U:"):
                ids.append(r[1])
        elif r.get('platform','Kickstarter')=='Kickstarter':
            code=r.get('status') or r.get('decision') or ''
            if isinstance(code,str) and code.startswith(("W:","X:","I:","M:","L:")):
                ids.append(int(r['native_id']))
    add(f,ids)
print('after all loaded archived decisions',len(prior))
for f in w.glob('*native-history-guard-*.json'):
    add(f,map(int,read(f).get('Kickstarter',[])))
print('after conservatively excluding all known historical guard keys',len(prior))
w.joinpath("credit-set.json").write_text(json.dumps(sorted(prior))+'\n')
w.joinpath("observed-base-set.json").write_text(json.dumps(sorted(observed-exclude))+'\n')
w.joinpath("credit-extra-stats.json").write_text(json.dumps(source_counts,indent=2)+'\n')
d=sqlite3.connect(w/'webrobots.sqlite')
for source, in d.execute('select distinct source from listing'):
    groups=collections.Counter()
    for i,dt in d.execute('select distinct native_id,launched from listing where source=?',(source,)):
        y=datetime.fromtimestamp(dt,tz=timezone.utc).year
        groups[(y,'already_observed' if i in observed else 'missing_base_observed','already_credited' if i in prior else 'missing_partial_credit')]+=1
    print(source,collections.Counter({k:sum(v for key,v in groups.items() if key[1:]==k) for k in {key[1:] for key in groups}}))
