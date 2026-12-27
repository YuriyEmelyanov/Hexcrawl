import json,statistics,pathlib,collections
def data(file):return [json.loads(line) for line in open(file) if line.startswith('{')]
a='qa/final/'
for root in [a,'tech/']:
 j=json.load(open(root+'reconciliation.json'))
 print(root, {k:len(v) for k,v in j.items()},len(set(x['path'] for x in j['index'])))
 print(collections.Counter((x[0],x[1]) for x in j['pairs']))
 assert not j['errors'] and all(x[4].strip() and x[5].strip() and not x[-1] for x in j['pairs'])
 for fn in (['input','shift','edge','ru210'] if root==a else ['input','shift']):
  f=root+fn+'.log'; d=data(f)
  reduced=[x for x in d if x['stage']=='reduced']
  print(f,len(reduced),sum(x['stage']=='before' and not x['send']['visible'] for x in d),sum('delivery 1 ' in line for line in open(f)))
  assert all(x[c]['hit'] and x[c]['visible'] and x['len']>0 for c in ('field','send') for x in reduced)
for f in ['qa/layout-old556.log',a+'paired.log']:
 d=data(f)
 print(f,len(d),[statistics.median(t[i] for x in d for t in x['times']) for i in [0,1]])
 assert len({(x['role'],x['width'],x['lang']) for x in d})==28
t=[l for l in open(a+'ready.log') if l.startswith('hit ')]
print('ready',len(t),sum('false' in l for l in t))
for fn in ['retry','prior','fix','prev']:
 d=open('critic/'+fn+'.log').read()
 print(fn,d.count('same draft true'),d.count('draft 336'),d.count('aria-pressed="true">Лада'),d.count('id="vtt-tab-characters"'))
