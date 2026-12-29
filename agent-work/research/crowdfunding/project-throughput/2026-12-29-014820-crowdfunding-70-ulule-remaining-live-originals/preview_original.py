"""Generate compact original creator descriptions for human scope review."""
import json,re,sys
from pathlib import Path
from screen_ulule import FORMATS, clean, MIXED, ALIAS
rows=[]
for line in Path(sys.argv[1]).read_text().splitlines():
    row=json.loads(line)
    if row.get('failure'): continue
    a=[row['title']+' '+row['pitch']]+row['fields']['description']['paragraphs']
    funding=row['fields']['description_funding']['paragraphs']
    options=[(j,s) for j,s in enumerate(a[:15]) if len(clean(s))>32]
    def rank(x):
        j,s=x
        t=clean(s)
        return (3*(j==0)+sum(bool(p.search(t)) for p in FORMATS.values()) + 4*bool(re.search(r'\b(?:projet|financ\w*|nous voulons|notre objectif|nous souhaitons|particip\w*|premier|notre|realiser|creation|sortie|acheter|achever|soutenir|devenir|production|saison|concert|tournee|recueil|exposition|concert|photogr\w*|sculpt\w*|chantier|edition|construction|livre|imprimer)\b',t)) - j/2)
    if not options: continue
    j,s=max(options,key=rank)
    f=[(k,v) for k,v in enumerate(funding) if len(clean(v))>25]
    k,v=max(f,key=lambda x:rank((x[0]+1,x[1]))) if f else (-1,'')
    clean_display=lambda s: ' '.join(s.split())
    rows.append((row['native_id'],j,k,clean_display(row['title'])[:52],clean_display(s)[:147],clean_display(v)[:105]))
for r in rows: print(*r,sep='\t')
