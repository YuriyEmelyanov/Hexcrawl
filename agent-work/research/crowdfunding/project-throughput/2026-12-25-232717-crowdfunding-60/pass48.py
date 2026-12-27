"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth','twentyfirst','twentysecond','twentythird','twentyfourth','twentyfifth','twentysixth','twentyseventh'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
for period in ('44-early','44-later','45-early','45-later','46-early','46-later','47-early','47-later'):
 ledger=root/f'pass{period}.ndjson'
 if ledger.is_file():
  guard.update(r[0] for r in map(json.loads,ledger.open()))
prior=json.loads((root/'pass48_spec.json').read_text())
rules={c:[(tag,re.compile(r"\b(?:"+q+r")\b",re.I),re.compile(r"\b(?:"+u+r")\b",re.I)) for tag,q,u in v] for c,v in prior.items()}
risk=re.compile(r'\b(?:game[rs]?|games|gaming|rpg\w*|fantasy|lore|maps?|worldbuilding|saga|dice|alternate reality|choose your own|cosplay|interactive|superheroes?|eldritch|tarot|escape room|cardgame\w*|mahjong|roleplaying|art.p[gq]|real.time battles|virtual reality|augmented reality|conan|dragon\w*|magical|magic|demonic|mythos|dragons?|rpg|virtual reality|adaptable|post.apocalyptic|miniatur\w+|zines?|holographic|collectibles|relaunch|re[- ]launch|second attempt)\b',re.I)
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
   if len(p.split())<7 or norm(t)==norm(p):continue
   if re.search(r'\b(?:fantastical|mythic|wargaming|fandom|playmat|figurines?|monster\w*|dungeons?|fans of|gaming accessories|legos?|lego.style|romantasy|animated characters)\b',txt,re.I):
    held.add(i);continue
   if re.search(r'\b(?:collect them all|werewolf|werewolv\w*|vampire\w*|superhero\w*|comic convention|fan.art|pokemon|8.bit|table.top decor|character cards?|cross.platform game)\b',txt,re.I):
    held.add(i);continue
   if re.search(r'\b(?:pre.supported|unsupported files|3d designer|stl packs?|printable models?|roleplay|miniature stand)\b',txt,re.I):
    held.add(i);continue
   if c.startswith('games') or re.search(r'\b(?:role.play|storytelling game|playtest|gaming|TTRPG|gacha|modding|DND|VTT|stat blocks?|adventur\w*|dungeons?|gamif\w*|immersive world|rpg|virtual reality)\b',txt,re.I):continue
   groups=rules.get(c,[])+rules.get(c.split('/')[0],[]) if '/' in c else rules.get(c,[])
   for tag,a,b in groups:
    e=a.search(p)
    if not e:continue
    q=next((x for x in b.finditer(p) if x.group().casefold() not in e.group().casefold() and e.group().casefold() not in x.group().casefold()),None)
    if tag.startswith(('digital application','web utility')) and not re.search(r'\b(?:find|search|order|send|buy|sell|post|track|pay|collect|measure|manage|compare|apply|check|register|schedule|monitor|enter|record|book|create|list|rent|teach|learn|manage|print|read|publish|listen|stream|download|upload|edit|receive|bids?|hire|cook|train|deliver|donate|save|transfer|scan|trouver|publier)\b',p,re.I):continue
    if re.search(r'\b(?:avatars?|loot|virtual currency|mobile gaming|game mechanics|players?|characters?|role.play|storytelling platform|illustration assets?|mapping software|map editor|locations? on a grid)\b',txt,re.I):
     held.add(i);continue
    if tag.startswith('fixed written fiction') and (re.search(r'\b(?:paranormal|supernatural|lit.rpg|immortals?|medieval fantasy|cosmic horror|manga|dystopian)\b',txt,re.I) or not re.search(r'\b(?:published|print\w*|chapters?|self.publish\w*|pages?|readers?|edited|illustrat\w*|audiobooks?|narrated|pre.orders?)\b',p,re.I)):continue
    if q and i not in {1796144121,23244454,1171739262,1812412732,1566056502,1065194491,477354062}:
     matches[i].append((ar,ix,day,t,p,c,tag,e.group()+' | '+q.group()))
     break
  sigs=defaultdict(set)
  for i,p in db.execute('select id,pitch from witness'):
   if i in matches: sigs[norm(p)].add(i)
  for i,p in db.execute('select id,pitch from witness'):
   q=norm(p)
   if q in sigs:sigs[q].add(i)
  alias={i for ids in sigs.values() if len(ids)>1 for i in ids}
  (root/'pass48-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass48-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass48-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
