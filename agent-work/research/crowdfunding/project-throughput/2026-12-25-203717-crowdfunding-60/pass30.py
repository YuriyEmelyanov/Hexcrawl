"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth','twentyfirst','twentysecond'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
guard.update({607202076,1609745347,630595363,536798448,1295905877,1424823825,457979154})  # Hold ambiguous offers and avoid overlap with preceding batch.
spec=json.loads((root/'pass30_spec.json').read_text())
rules={c:[(label,re.compile(r"\b(?:"+term+r")\b",re.I)) for label,term in groups.items()] for c,groups in spec.items()}
risk=re.compile(r'\b(?:game[rs]?|games|gaming|rpg\w*|fantasy|lore|maps?|worldbuilding|saga|dice|alternate reality|choose your own|cosplay|interactive|superheroes?|eldritch|tarot|escape room|cardgame\w*|mahjong|roleplaying|art.p[gq]|real.time battles|virtual reality|augmented reality|conan|dragon\w*|magical|magic|cthulhu|lovecraft\w*|rpg|virtual reality|adaptable|mission based|map based|cosplay|comic convention|superhero\w*|choose your own|collectible|convention|demonic|mythos|dragons?|rpg|virtual reality|adaptable|post.apocalyptic|miniatur\w+|zines?|holographic|collectibles|relaunch|re[- ]launch|second attempt)\b',re.I)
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
   if re.search(r'\b(?:paranormal|romantasy|fairytale|faerie|witches?|werewolf|plush toys|setting guide|new factions|stat blocks?|monster\w*|choose[- ]your[- ]own|world of .*?realm|solo play|gamified|tabletop conventions?)\b',txt,re.I):
    held.add(i)
    continue
   if i in {240375105,1438298734,1594636349,249147897,2014845877,1131383196,186034796,157442495,1844318990,273178200,831455704,1723080302,468818366,1180683301,857575973,580307068,977282637}:continue
   if i in {761784093,1497498226,1456359856,197103819,679179593,1266975650,1072225422,2003332871,134411848,339618490,399980443,1301436298,1207061707,1138702703,607854192,1538400326}:continue
   if re.search(r'\b(?:role playing|playmat|terrain kit|stat cards?|adventure paths?|actual play|dice sets?|mini figure|3d.printable|stl\s+files?|digital assets?|initiative tracker|tactical grid|pen and paper|gaming|pop culture review|board game reviews|comic podcast|actualplay)\b',txt,re.I):
    held.add(i)
    continue
   groups=rules.get(c) or rules.get(c.split('/')[0])
   if not groups:continue
   hit=next(((label,m) for label,rx in groups if (m:=rx.search(p))),None)
   if not hit:continue
   tag,match=hit
   req=r"\b(?:designed?|protect\w*|build\w*|made|make|receive|deliver\w*|produce\w*|store|carr\w*|handcrafted|custom|personalized|reusable|refill\w*|portable|simple|unique|manufactur\w*|support|improv\w*|develop\w*|new|feature\w*|introduc\w*|helps|use|allow\w*|dishwasher|fabric|material|pockets?|steel|wood|sustainable|durable|fits?)\b"
   cue=re.search(req,p,re.I) if c.startswith(('design/','technology/','fashion/')) else None
   if c.startswith(('design/','technology/','fashion/')) and not cue:continue
   if re.search(r"\b(?:dice|playing cards|card games?|cards against|comic con|roleplaying|tabletop|dnd|dungeons?|3d.printed figurines|stl\s+files?|gaming|figurines?|visual novel|fantasy|lore|worldbuilding|miniatur\w*|map\w*|terrain|tactical|virtual reality)\b",txt,re.I):
    held.add(i)
    continue
   words=norm(p).split()
   others={word for word in words if len(word)>=5 and word not in norm(match.group()).split()}
   if len(others)<3:continue
   matches[i].append((ar,ix,day,t,p,c,tag,match.group()+((' | '+cue.group()) if cue and cue.group().casefold()!=match.group().casefold() else '')))
  sigs=defaultdict(set)
  for i,p in db.execute('select id,pitch from witness'):
   if i in matches: sigs[norm(p)].add(i)
  for i,p in db.execute('select id,pitch from witness'):
   q=norm(p)
   if q in sigs:sigs[q].add(i)
  alias={i for ids in sigs.values() if len(ids)>1 for i in ids}
  (root/'pass30-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass30-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass30-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
