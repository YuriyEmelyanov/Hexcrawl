"""Resolve inspected literal patterns to stored authored paragraphs for replay."""
import csv,json,re,unicodedata
from pathlib import Path
p=Path(__file__).parent
def n(s):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFKD',s.lower().replace('’',"'")) if not unicodedata.combining(c)).split())
spec={int(i):(rule,a,b) for i,rule,a,b in csv.reader((p/'selected-evidence.tsv').open(),delimiter='\t')}
miss=set(spec)
final=[]
for j in (97,98):
    for line in (p.parent/f'batch{j}/reward-captures.ndjson').open():
        x=json.loads(line); i=x['native_id']
        if i not in spec:continue
        rule,a,b=spec[i]
        fields=[x['title'],x['pitch']]
        for fld in ['description','description_funding']:
            fields.extend(x['fields'][fld]['paragraphs'])
        for r in x['reward_details']:
            fields.extend(r['titles']+r['paragraphs'])
        fields=list(dict.fromkeys(n(s) for s in fields))
        pairs=[(ma[0],mb[0]) for a0 in fields if (ma:=re.search(n(a),a0))
               for b0 in fields if b0!=a0 and (mb:=re.search(n(b),b0))]
        if pairs:
            final.append((i,rule,*pairs[0]))
            miss.remove(i)
(p/'manual-evidence.tsv').write_text(''.join('\t'.join(map(str,row))+'\n' for row in sorted(final)))
print(len(final), "exact pairs", sorted(miss))
