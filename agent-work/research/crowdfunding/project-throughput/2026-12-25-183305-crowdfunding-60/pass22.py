"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
guard.update({685810372,93022453,374262,2013559906,1800360738,47444587,851563191,1566976476,884229724,1398062462,1705465257,130950453,547429744,1037720423,1419891382,168821836,2020643769,84535061,929639065,432057946,1368057518,654515528,400988747,649563214,2146145488,978984372,2142388874,688543548,746872450,591424230,2024339847,1954063300,1571794570,348366262,1928350818,1572423877,1286037539,1832484577,1503563784,95648945,382337581,1564110996,1856242291,862998146,316912332,926933999,1926283514,815773523,2076257758,1616002824,890197349,742279114,1181525602,1094816814,2002050686,404526927,430228664,523856930,1685686558,540223789,1203920548,1467464405,1853574554,595040755,437323873,705783769,513017602,900300305,1408946234,2077856496,2111910259,1417846193,647399481,1768304450,1446103358,1505510688,48853182})  # Hold ambiguous mixed formats and similar relaunches, and guard against earlier decisions.
spec={'print publication on topic of lived experience': ('\\b(?:book|memoir|poetry|collection|oral\\s+history|magazine|zine|publication|newspaper|photo\\s+essay)\\b', '\\b(?:childhood\\s+memories|living\\s+with|life\\s+with|family\\s+recipes|cooking\\s+from|travel\\s+essays|local\\s+history|growing\\s+up|personal\\s+experiences|my\\s+recovery|health\\s+journey|surviving\\s+cancer|family\\s+history|my\\s+divorce|my\\s+childhood|racism\\s+in|mental\\s+health|film\\s+photography|musicians|portrait\\s+of|portraits\\s+of|documenting\\s+the\\s+lives|oral\\s+histories|true\\s+stories|interviews\\s+with|memoirs\\s+of|photographs\\s+from|stories\\s+from\\s+real)\\b'), 'children print or phonics with reading format': ('\\b(?:childrens|children.s|young\\s+readers|picture\\s+book|readers\\s+ages|early\\s+readers|kids\\s+book)\\b', '\\b(?:reading|readers|read\\s+aloud|read\\s+to|literacy|bedtime\\s+story|bedtime\\s+stories|childrens\\s+book|children.s\\s+book|book|print|picture\\s+book|illustrations|illustrated|rhym\\w+|picture\\s+books|learn\\s+to\\s+read|reads|poetry|alphabet|phonics|life\\s+lessons|pages)\\b'), 'performer work supported with named live technique': ('\\b(?:plays?|production|tours?|concert|performances?|theater|theatre|circus|ballet|show|fringe|one\\s+woman)\\b', '\\b(?:festival|playwright|choreographer|comedians|rehearsing|rehearsal\\s+space|pay\\s+our\\s+artists|audience\\s+members|lighting\\s+and\\s+sound|hire\\s+musicians|sound\\s+equipment|costumes|sets|play\\s+on\\s+stage|season\\s+of\\s+plays|staging|staged|stage\\s+performance|live\\s+audience|live\\s+performers|performance\\s+venue|students\\s+perform|live\\s+music|dancing|dance\\s+performance)\\b'), 'service or nonfiction reporting with named purpose': ('\\b(?:blog|reporting|publishing|podcast|interview|radio|newsletter|documentary|coverage|journalism|website)\\b', '\\b(?:local\\s+government|local\\s+news|city\\s+council|political\\s+campaigns|local\\s+elections|fact\\s+checking|interviews\\s+with\\s+artists|interviews\\s+with\\s+musicians|interviews\\s+with\\s+patients|economic\\s+issues|local\\s+businesses|agriculture|vegetable\\s+gardens|for\\s+children\\s+in\\s+need|resettlement|chronic\\s+health|environmental\\s+education|teaching\\s+english|indigenous\\s+voices|social\\s+justice|school\\s+districts|repair\\s+cafes|school\\s+projects|animal\\s+adoption|fair\\s+trade|transportation\\s+issues)\\b')}
rules=[(k,re.compile(a,re.I),re.compile(b,re.I)) for k,(a,b) in spec.items()]
risk=re.compile(r'\b(?:game[rs]?|games|gaming|rpg\w*|fantasy|lore|maps?|worldbuilding|saga|dice|alternate reality|choose your own|cosplay|interactive|superheroes?|eldritch|tarot|escape room|cardgame\w*|mahjong|roleplaying|art.p[gq]|real.time battles|virtual reality|augmented reality|conan|dragon\w*|magical|magic|post.apocalyptic|miniatur\w+|zines?|holographic|collectibles|relaunch|re[- ]launch|second attempt)\b',re.I)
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
   for tag,a,b in rules:
    e=a.search(p) or a.search(t)
    if not e:continue
    q=next((x for x in b.finditer(p) if x.group().casefold() not in e.group().casefold() and e.group().casefold() not in x.group().casefold()),None)
    if q and i not in {1797973382,1333158808,777714941}:
     matches[i].append((ar,ix,day,t,p,c,tag,e.group()+' | '+q.group()))
     break
  sigs=defaultdict(set)
  for i,p in db.execute('select id,pitch from witness'):
   if i in matches: sigs[norm(p)].add(i)
  for i,p in db.execute('select id,pitch from witness'):
   q=norm(p)
   if q in sigs:sigs[q].add(i)
  alias={i for ids in sigs.values() if len(ids)>1 for i in ids}
  (root/'pass22-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass22-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass22-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
