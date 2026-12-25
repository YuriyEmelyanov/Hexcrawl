from remain8 import db,guard,root
import json,re
ids={x[0] for x in db.execute('select id from project')}
for name in ('stock8-early','stock8-later'):
 for r in map(json.loads,(root/(name+'.ndjson')).open()):guard.add(r[0])
f=next(root.glob('repo/**/next-early-ready-inputs.json'))
rows=[r for r in json.load(f.open()) if r['native_id'] in ids-guard]
(root/'curate8-input.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
for n,r in enumerate(rows):print(n,r['title'],'|',re.sub(r'"+','"',r['pitch'])[:195])
