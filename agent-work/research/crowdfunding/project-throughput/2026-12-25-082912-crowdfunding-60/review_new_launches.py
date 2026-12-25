"""Dispositions for specific creator offers, by anchored original snapshot row."""
import json
from pathlib import Path
p=Path(__file__).parent
rows=[json.loads(line) for line in (p/'new-population-text.ndjson').open()]
groups={
 'explicit conventional media or real-world performance': [0,1,7,12,17,18,22,45,47,49,50,51,53,54,67,70,73,75,78,79],
 'stated food production or food venue': [13,14,21,23,28,30,37,40,56,80],
 'stated physical consumer product or device': [3,4,10,15,19,24,25,31,34,39,41,42,55,57,60,61,63,77],
 'specific unrelated software or fixed contest': [9,26,29,36,52,62,74],
}
verdicts={i:v for v,items in groups.items() for i in items}
assert len({r['native_id'] for r in rows})==len(rows)==81
open_items=[]
out=[]
for ix,r in enumerate(rows):
 if ix in verdicts:
  out.append({**r,'verdict':'excluded','rationale':verdicts[ix],'creator_text_locator':'original title and author blurb in captured source row; match native ID, slug and UTC launch'})
 else:
  candidate=r['native_id'] in {266566607,1232397860,1769431411,1349483811}
  open_items.append({**r,'status':'candidate_hold' if candidate else 'insufficient_purpose_evidence','reason':'Potential tabletop RPG, campaign accessory, or relevant map; exact support and regional scope unconfirmed.' if candidate else 'Short creator text or scope ambiguity is insufficient for a decision.'})
for name,values in [('snapshot-novel-verdicts',out),('snapshot-novel-unresolved',open_items)]:
 (p/(name+'.ndjson')).write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in values))
print('verdicts',len(out),'held',len(open_items))
