"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth','twentyfirst','twentysecond','twentythird','twentyfourth','twentyfifth','twentysixth','twentyseventh','twentyeighth','twentyninth','thirtieth','thirtyfirst','thirtysecond','thirtythird','thirtyfourth','thirtyfifth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
for period in ('69-early','69-later','70-early','70-later','71-early','71-later','72-early','72-later','73-early','73-later','75-early','75-later','76-early','76-later','77-early','77-later','78-early','78-later','79-early','79-later','81-early','81-later','82-early','82-later','83-early','83-later','84-early','84-later','85-early','85-later','86-early','86-later','87-early','87-later'):
 ledger=root/f'pass{period}.ndjson'
 if ledger.is_file():
  guard.update(r[0] for r in map(json.loads,ledger.open()))
guard.update(r['native_id'] for r in map(json.loads,(root/'warc2-reviewed.ndjson').open()))
spec=json.loads((root/'pass88_spec.json').read_text())
platform,format,delivery,hard_hold=[re.compile(r"\b(?:"+spec[key]+r")\b",re.I) for key in ('platform','explicit_format','play_or_delivery','hard_hold')]
def norm(p):
 return ' '.join(re.findall(r"[^\W_]+",p.casefold()))
def main():
 matches,held=defaultdict(list),set()
 with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
  for i,ar,ix,day,t,p,c in db.execute('select * from witness'):
   if i in guard: continue
   txt=t+' '+p
   if hard_hold.search(txt):
    held.add(i);continue
   if c not in spec['digital_category']:continue
   if len(p.split())<7 or norm(t)==norm(p):continue
   a=platform.search(txt)
   b=format.search(txt)
   d=delivery.search(p)
   if not (a and b and d):continue
   if re.search(r"\b(?:virtual currency|portal for game developers|developer toolkit|game studio|gaming marketplace|gaming channel|gaming news|kickstarter exclusive physical edition)\b",txt,re.I):
    held.add(i);continue
   if i not in set():
    matches[i].append((ar,ix,day,t,p,c,"standalone video game with explicit platform and delivery or engine",a.group()+' | '+b.group()+' | '+d.group()))
  sigs=defaultdict(set)
  for i,p in db.execute('select id,pitch from witness'):
   if i in matches: sigs[norm(p)].add(i)
  for i,p in db.execute('select id,pitch from witness'):
   q=norm(p)
   if q in sigs:sigs[q].add(i)
  alias={i for ids in sigs.values() if len(ids)>1 for i in ids}
  (root/'pass88-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass88-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass88-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
