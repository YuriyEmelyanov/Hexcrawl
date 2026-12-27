"""Write a reproducible increment with non-overlapping native launch IDs."""
from collections import Counter,defaultdict
from hashlib import sha256
from pathlib import Path
import gzip,json,sys
root=Path(__file__).parent
kind,tag,*args=sys.argv[1:]
def write(rows, summary):
    data=json.dumps(rows,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode()
    file=root/f'{tag}-ledger.json.gz'
    file.write_bytes(gzip.compress(data,mtime=0))
    summary.update(ledger_sha256=sha256(file.read_bytes()).hexdigest())
    (root/f'{tag}-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
    print(json.dumps({k:v for k,v in summary.items() if k!='by_year'},ensure_ascii=False))
if kind=='story':
    start,end=map(int,args)
    rows=[]
    with (root/'batch-results.jsonl').open() as stream:
      for i,line in enumerate(stream):
        if i>=end:break
        if i<start:continue
        row=json.loads(line)
        if row['status']=='W:L:suit-deck':
            row.update(automated_rule=row['status'],status='U:card_products_require_companion_use_review')
        rows.append(row)
    assert len(rows)==end-start==len({r['native_id'] for r in rows})
    by=defaultdict(Counter)
    for row in rows:by[row['launch_year']][row['status']]+=1
    counts=Counter(r['status'] for r in rows)
    write(rows,dict(attempted=len(rows),reviewed=sum(v for k,v in counts.items() if k.startswith('W:')),by_year=by,counts=counts,local_log_range=[start,end]))
elif kind=='offline':
    explicit=json.loads((root/'explicit-matches.json').read_text())
    items=json.loads((root/'item-matches.json').read_text())
    chosen={}
    counts=defaultdict(Counter)
    for year,ident,rule,origin,offset in explicit:
        assert ident not in chosen
        chosen[ident]=[year,ident,'excluded',rule,'campaign CSV data records',origin,offset]
        counts[year][rule]+=1
    overlaps=0
    hold={}
    for year,ident,rule,item_id in items:
        if ident in chosen:overlaps+=1;continue
        if ident==153792758:
            hold[ident]='Sculptor tied to a tabletop game range; art book content boundaries require publisher confirmation.'
            continue
        chosen[ident]=[year,ident,'excluded',rule,'Berkeley item primary evidence',item_id,None]
        counts[year][rule]+=1
    write(sorted(chosen.values()),dict(reviewed=len(chosen),by_year=counts,explicit_rows=len(explicit),item_rows=len(items),overlap=overlaps,uncounted=hold,
      fields=['launch_year','kickstarter_native_id','decision','rule','source','source_record','blurb_character_offset']))
