"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
guard.update({1032081837,1128957804,640465348,2070384208,871711462})  # Hold ambiguous project formats in the validated sample.
spec={
 key:(r"\b(?:"+obj+r")\b",r"\b(?:"+verb+r")(?:s|ed|ing)?\b")
 for key,(obj,verb) in json.loads((root/'pass18_patterns.json').read_text()).items()
}
rules=[(k,re.compile(a,re.I),re.compile(b,re.I)) for k,(a,b) in spec.items()]
risk=re.compile(r'\b(?:game[rs]?|games|gaming|rpg\w*|fantasy|lore|maps?|worldbuilding|saga|dice|alternate reality|choose your own|cosplay|interactive|cardgame\w*|mahjong|roleplaying|art.p[gq]|real.time battles|virtual reality|augmented reality|conan|dragon\w*|magical|magic|post.apocalyptic|miniatur\w+|zines?|holographic|collectibles|relaunch|re[- ]launch|second attempt)\b',re.I)
def norm(p):
 return ' '.join(re.findall(r"[^\W_]+",p.casefold()))
def main():
 matches,held=defaultdict(list),set()
 with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
  for i,ar,ix,day,t,p,c in db.execute('select * from witness'):
   if i in guard: continue
   txt=t+' '+p
   if any(x.search(txt) for x in (MIX,ambig,sensitive,rpg,HOLD,ambiguous_non_screen,risk)):
    held.add(i);continue
   if len(p.split())<9 or norm(t)==norm(p):continue
   pp=norm(p)
   for tag,a,b in rules:
    for verb in b.finditer(pp):
     hit=a.search(pp,verb.end(),min(len(pp),verb.end()+68))
     if not hit: continue
     between=pp[verb.end():hit.start()].strip()
     if not re.fullmatch(r"(?:(?:the|a|an|our|my|this|your|its|new|brand|own|original|first|third|second|debut|professional|independent|little|short|upcoming|latest|next|living|own|local|unique|family|run|handmade|artisan|organic|small|community|physical|full|length|feature|fresh|illustrated|indie|recorded|studio|music|live|fullcolor|hardback|hardcover|digital|pilot|award|winning|artisan|documentary|educational)\s*){0,6}",between):
      continue
     if tag.startswith('publication') and re.search(r"\b(?:magical|magic|fairy|dragons?|wizards?|campaigns?|horror|crafting a world|story worlds?|table top|mythology)\b",txt,re.I):
      continue
     matches[i].append((ar,ix,day,t,p,c,tag,pp[verb.start():hit.end()]))
     break
    if i in matches:break
  sigs=defaultdict(set)
  for i,p in db.execute('select id,pitch from witness'):
   if i in matches: sigs[norm(p)].add(i)
  for i,p in db.execute('select id,pitch from witness'):
   q=norm(p)
   if q in sigs:sigs[q].add(i)
  alias={i for ids in sigs.values() if len(ids)>1 for i in ids}
  (root/'pass18-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass18-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass18-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
