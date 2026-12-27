"""Count evidence availability in the guarded Kickstarter queue without classifying a launch."""
from pass102 import guard, norm, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen, risk
import json,re,sqlite3
from collections import Counter, defaultdict

def main():
 for part in ('early','later'):
  p=root/f'pass102-{part}.ndjson'
  if p.is_file():
   guard.update(json.loads(l)[0] for l in p.open())
 groups=defaultdict(Counter)
 totals=defaultdict(Counter)
 with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
  current=None
  for i,date,is_protected,title,pitch,category,source in db.execute('select p.id,p.utc,p.protected,w.title,w.pitch,w.category,w.source from project p join witness w on p.id=w.id order by p.id,length(w.pitch) desc,w.source'):
   if i in guard:continue
   if i!=current:
    current=i
    period='2010–2018' if date[:4]<='2018' else '2019–2026'
    head=category.split('/')[0] or 'unlabelled'
    status='protected' if is_protected or any(x.search(title+' '+pitch) for x in (MIX,ambig,sensitive,rpg,HOLD,ambiguous_non_screen,risk)) else 'ordinary'
    item=(period,head,status)
    totals[period]['unique_in_local_residual']+=1
    groups[period][head]+=1
    if status=='protected':totals[period]['protected_in_stored_index_or_witness']+=1
    if norm(pitch)!=norm(title) and len(norm(pitch).split())>=10:
     totals[period]['distinct_pitch_10_or_more_words']+=1
     if status=='ordinary':totals[period]['ordinary_and_pitch_10_or_more_words']+=1
   else:
    totals[item[0]]['additional_pitch_records']+=1
 report={'scope':'Guarded SQLite archive input only. These counts describe the available corpus and do not increment the numerator or replace the known-project denominator. Protected rows require a dedicated decision; an ordinary pitch is not a verdict.',
     'corpora':{p:dict(x) for p,x in totals.items()},
     'categories':{p:dict(x.most_common()) for p,x in groups.items()}}
 (root/'remaining-offers-inventory.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
 print(report['corpora'])
if __name__=='__main__':main()
