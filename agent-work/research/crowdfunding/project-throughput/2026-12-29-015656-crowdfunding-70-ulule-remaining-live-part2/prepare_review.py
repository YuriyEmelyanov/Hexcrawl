"""Bind reviewed original scopes to original paragraph IDs."""
from pathlib import Path
import json,sys
p=Path(sys.argv[1])
raw=[x.split('\t',5) for x in (p/'review-input.tsv').read_text().splitlines()]
loc={i:(int(j),int(k)) for i,j,k,*_ in raw}
alt=p/'positions.tsv'
if alt.exists():
    for line in alt.read_text().splitlines():
        ident,a,f=line.split('\t')
        loc[ident]=int(a),int(f)
approved={}
for row in (p/'approved.tsv').read_text().splitlines():
    ident,group,rule=row.split('\t',2)
    if ident not in loc:
        continue
    a,f=loc[ident]
    assert ident not in approved
    approved[ident]={'scope':group,'about_para':a,'funding_para':f if f>=0 else None,'matched_format':rule}
(p/'manual.json').write_text(json.dumps(approved,indent=2,ensure_ascii=False)+'\n')
