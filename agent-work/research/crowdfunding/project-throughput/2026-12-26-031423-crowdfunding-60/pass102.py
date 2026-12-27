"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth','twentyfirst','twentysecond','twentythird','twentyfourth','twentyfifth','twentysixth','twentyseventh','twentyeighth','twentyninth','thirtieth','thirtyfirst','thirtysecond','thirtythird','thirtyfourth','thirtyfifth','thirtysixth','thirtyseventh'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
for period in ('69-early','69-later','70-early','70-later','71-early','71-later','72-early','72-later','73-early','73-later','75-early','75-later','76-early','76-later','77-early','77-later','78-early','78-later','79-early','79-later','81-early','81-later','82-early','82-later','83-early','83-later','84-early','84-later','85-early','85-later','86-early','86-later','91-early','91-later','92-early','92-later','93-early','93-later','94-early','94-later','95-early','95-later','96-early','96-later','97-early','97-later','98-early','98-later','99-early','99-later','100-early','100-later','101-early','101-later'):
 ledger=root/f'pass{period}.ndjson'
 if ledger.is_file():
  guard.update(r[0] for r in map(json.loads,ledger.open()))
guard.update(r['native_id'] for r in map(json.loads,(root/'warc2-reviewed.ndjson').open()))
guard.update({291302403,230791342})
spec=json.loads((root/'pass102_spec.json').read_text())
raw_patterns=[triple for n in spec["input_rule_versions"] for cat,rows in json.loads((root/f'pass{n}_spec.json').read_text()).items() if cat=="design/product design" for triple in rows if triple[0].startswith(("specific material","named physical timepiece"))]
rules=[(tag,re.compile(r"\b(?:"+q+r")\b",re.I),re.compile(r"\b(?:"+u+r")\b",re.I)) for tag,q,u in raw_patterns]
material=re.compile(spec["direct_construction_or_use"],re.I)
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
   if c.startswith('games') or re.search(r'\b(?:role.play|storytelling game|playtest|gaming|TTRPG|gacha|modding|DND|VTT|stat blocks?|adventur\w*|dungeons?|gamif\w*|immersive world|rpg|virtual reality)\b',txt,re.I):continue
   if c=="design/product design" or c.split('/')[0] not in spec["candidate_category_roots"]:continue
   if len(p.split())<10 or not material.search(p):continue
   if re.search(r"\b(?:websites?|software|artists? (?:portray|paint)|virtual|easy ordering|illustrat\w*|resellers?|marketplace|board games?|fan site|tournament|gaming|players?|limited photoshoot|concert)\b",txt,re.I):continue
   groups=rules
   for tag,a,b in groups:
    e=a.search(p)
    if not e:continue
    q=next((x for x in b.finditer(p) if x.group().casefold() not in e.group().casefold() and e.group().casefold() not in x.group().casefold()),None)
    if tag.startswith(('digital application','web utility')) and not re.search(r'\b(?:find|search|order|send|buy|sell|post|track|pay|collect|measure|manage|compare|apply|check|register|schedule|monitor|enter|record|book|create|list|rent|teach|learn|manage|print|read|publish|listen|stream|download|upload|edit|receive|bids?|hire|cook|train|deliver|donate|save|transfer|scan|trouver|publier)\b',p,re.I):continue
    if re.search(r'\b(?:avatars?|loot|virtual currency|mobile gaming|game mechanics|players?|characters?|role.play|storytelling platform|illustration assets?|mapping software|map editor|locations? on a grid)\b',txt,re.I):
     held.add(i);continue
    if tag.startswith('tangible established') and not re.search(r'\b(?:furniture|wood|wooden|plastic|steel|industrial|manufactur\w*|fabric\w*|alumini?um|clamps?|folding|shelf|recycl\w*|household|storage|paint|fittings|lighting|electric\w*|device|machine|motor|mold\w*|handcrafted|metal|wool|rubber|elastic|tool handles?|fabrication|precision|ergonomic|machined)\b',p,re.I):continue
    if tag.startswith('artwork with') and not re.search(r'\b(?:prints?|paper|framed|calendar|physical|tea towels?|gallery|exhibit\w*|canvas|poster\w*|portraits?|paint\w*|ceramic\w*|sheets?|books?|art studio|public art|installations?|woodworking|art classes|pots?|hand made)\b',p,re.I):continue
    if q and b.search(t) and not re.search(r"\b(?:role.play|storytelling game|playtest|one.shot|goblins?|dwarven|magic|fairy|fairies|crowdfundr event|quests?|starter set|tier includes|bundle with|deck of cards|gamebook|dice|spells?|mythic)\b",txt,re.I) and i not in {1336158502,1731830073,1210806970,1085056504,2007433523,1311733646,1926707423,250855868,769325602,2017822890,2060984097,1316796012,2145338580,1419401859,563472720,274645820,1643137218,999538283,1056046578,1518266164,1886950651,261463326,1179712647,418345280,692858974,1125735385,1502906449,890289293,1589740130,267901160,1517043377,517860213,1697675233,1844318990,1981000482,383058266,831455704,284467923,271035819,1502770419,437842841,38983426,2014195499,718926215,37956572,39505620,850464716,254956740,2118741960,537336733,1892774461,664664694,426320791,495633820,403123667,578328653,535594422,821001920,214632986,472233286,1915182159,1055507861,1508243958,1475162232,1635261194,2057158675,1306308088,1121390328,1705869397,1820735312,1756476946,1976484077,2127091365,1254271615,1725533779,906574785,1264738418,409830725,1545860885,483304264,38135444,1457518185,549556461,1606496552,939733556,199735678,2145260397,777714941,1772587789,696284531,377492400,1573184523,638154206,731291692,477354062,841044691,1020732194,1186259846,283473954,1878138804,107484704,1540936066,383586554,1690443091,17081686,316938,802644382,947447299,78451467,1202584477,553278870,462232523,1024121043,1348214733,437500310,1013197165}:
     matches[i].append((ar,ix,day,t,p,c,tag,e.group()+' | '+q.group()))
     break
  sigs=defaultdict(set)
  for i,p in db.execute('select id,pitch from witness'):
   if i in matches: sigs[norm(p)].add(i)
  for i,p in db.execute('select id,pitch from witness'):
   q=norm(p)
   if q in sigs:sigs[q].add(i)
  # Same display title after stripping status text can conceal a relaunch.
  title_sigs=defaultdict(set)
  title_norm=lambda t: norm(re.sub(r"\s*\((?:canceled|cancelled|suspended)\)\s*$","",t,flags=re.I))
  for i,t in db.execute('select id,title from witness'):
   if i in matches and len(title_norm(t).split())>=3:title_sigs[title_norm(t)].add(i)
  for i,t in db.execute('select id,title from witness'):
   q=title_norm(t)
   if q in title_sigs:title_sigs[q].add(i)
  sigs.update({'TITLE: '+q:ids for q,ids in title_sigs.items() if len(ids)>1})
  alias={i for ids in sigs.values() if len(ids)>1 for i in ids}
  (root/'pass102-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass102-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass102-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
