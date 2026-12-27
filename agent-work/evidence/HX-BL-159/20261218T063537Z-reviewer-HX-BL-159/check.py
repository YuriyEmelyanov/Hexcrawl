from pathlib import Path
import json,statistics,collections,zipfile,re
load=lambda p:json.load(open(p))
q=Path('qa/final'); t=Path('tech')
m=load('control/impl.json')
for k,row in m['rows'].items():assert (q/Path(row['evidence_ref']).name).stat().st_size
print('evidence files',len(m['rows']))
with zipfile.ZipFile(q/'layouts.zip') as z:
 assert z.testzip() is None
 print('layout',len(z.namelist()))
for d,files in [(q,['input','shift','edge','ru210']),(t,['input','shift'])]:
 for f in files:
  s=(d/(f+'.log')).read_text()
  frames=[json.loads(x) for x in s.splitlines() if x.startswith('{')]
  red=[x for x in frames if x['stage']=='reduced']
  assert all(x['field']['visible'] and x['field']['hit'] and x['send']['visible'] and x['send']['hit'] and x['focus']=='message' for x in red)
  assert len(re.findall('delivery 1 [0-9]+ ms true',s))==len(red)
  print(d,f,len(red),'before clips',[(x['id'],x['send']['r'][3]-x['size'][3]) for x in frames if x['stage']=='before' and not x['send']['visible']])
for p in ['qa/layout-old556.log','qa/final/paired.log']:
 a=[json.loads(x) for x in open(p) if x.startswith('{')]
 print(p,len(a),[statistics.median(y[i] for x in a for y in x['times']) for i in [0,1]],'scroll',max(r[-1] for x in a for r in x['size']))
idx=load(t/'reconciliation.json')
assert idx['index']==load(q/'reconciliation.json')['index']
seen=collections.defaultdict(set)
for x in idx['index']:seen[x['path']].add(tuple(x['at']))
extra=[]
for root in ['src','scripts/vtt-preview']:
 for p in Path('app',root).rglob('*'):
  if p.suffix not in ['.ts','.tsx','.mjs','.js','.html']: continue
  key=str(p.relative_to('app'))
  for i,line in enumerate(p.read_text().splitlines(),1):
   for m in re.finditer(r"""<(?:button|select|input|textarea|summary|dialog|h[1-6]|legend|a|details|fieldset|label|header|option|output|form|optgroup|progress)(?=[\s/>]|$)|(?:document\.createElement|node)\(['"](?:button|select|input|textarea|summary|dialog|h[1-6]|legend|a|details|fieldset|label|header|option|output|form|optgroup|progress)['"]""",line):
    col=len(line[:m.start()].encode('utf-16-le'))//2+1
    if (i,col) not in seen[key]:extra.append((key,i,col,line[max(0,col-5):col+45]))
print('independent scan misses',len(extra),extra[:20])
