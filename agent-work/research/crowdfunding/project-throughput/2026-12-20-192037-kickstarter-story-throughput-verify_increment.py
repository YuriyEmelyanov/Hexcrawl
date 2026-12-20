"""Reconcile reviewed native Kickstarter IDs and annual subtotals through the saved batch cursors."""
import gzip,json,os,sys
from collections import Counter,defaultdict
from pathlib import Path
root=Path(os.environ.get('HX_CURRENT_LEDGER_ROOT',Path(__file__).parent))
before=Path(os.environ.get('HX_PRIOR_KICKSTARTER_CORPUS_DIR',root.parent/'hx1725'))
excluded={r['native_id'] for r in json.loads((before/'kickstarter-cutoff.json').read_text())['exclude_from_all_sprint_counts']}
dates={}
decisions={}
origins=defaultdict(Counter)
history={}
prefix=('ks-db','ks-more','ks-apr2026','ks-late','ks-rewards','ks-format','ks-profile','ks-updates','ks-language')
def add(i,y,rule,origin,n=False):
 if i in excluded:raise ValueError(('out of scope',i))
 if i in dates and dates[i]!=y:raise ValueError((i,y,dates[i],origin))
 if i in decisions:raise ValueError(('multiple decisions',i,origin,decisions[i]))
 # This run did not broaden the archived denominator.
 if i not in dates:raise ValueError(('not in dated observation union',i,origin))
 decisions[i]=rule
 if n:origins[origin][y]+=1

for spec in prefix:
 for f in sorted(before.glob(spec+'-*.tsv.gz')):
  year=int(f.name.rsplit('-',1)[1][:4])
  with gzip.open(f,'rt') as s:
   for row in s:
    i,v,*_=row.rstrip().split('\t');i=int(i)
    if i in excluded:continue
    assert dates.setdefault(i,year)==year,(i,year,dates[i])
    if not v.startswith('U'):
     add(i,year,v,f.name)
     if v.startswith('H:'):history[i]=v
for native,v in json.loads((before/'published-manual-ks.json').read_text()).items():
 i=int(native)
 add(i,dates[i],'manual-confirmed prior', 'manual')
 if v:history[i]=True
for f in sorted(before.glob('story*-final.json')):
 for r in json.loads(f.read_text()):
  if r['status'].startswith('W:'):
   add(r['native_id'],r['launch_year'],r['status'],f.name)
baseline=len(decisions)
for arg in sys.argv[1:]:
 f=root/arg
 if f.suffix=='.gz':
  with gzip.open(f,'rt') as s:records=json.load(s)
 else:
  records=json.loads(f.read_text())
 for r in records:
  if isinstance(r,list):
   y,i,v,*_=r
  elif 'status' in r:
   if not r['status'].startswith('W:'):continue
   y,i,v=r['launch_year'],r['native_id'],r['status']
  else:
   y,i,v=r['year'],r['native_id'],r['decision']
  add(i,y,v,f.name,n=True)
by=defaultdict(Counter)
for i,y in dates.items():
 by[y]['observed_unique']+=1
 if i in decisions:by[y]['reviewed_unique']+=1
 else:by[y]['unresolved_unique']+=1
for source,h in origins.items():
 for y,n in h.items():by[y]['new_reviewed_unique_this_run']+=n
results={'years':by,'observed':len(dates),'reviewed':len(decisions),'previous_reviewed':baseline,'new_this_run':len(decisions)-baseline,
         'unresolved':len(dates)-len(decisions),'historical_in_baseline':len(history),'new_by_file_year':origins}
(root/'verification.json').write_text(json.dumps(results,indent=2))
print({k:v for k,v in results.items() if k not in ('years','new_by_file_year')})
