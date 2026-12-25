"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
guard.update({387652991,1253838588,1132416595,69599761,1175256971,228907795,1915365510,1020852662,1055662746})  # Hold ambiguous offers or a coincidental text match.
spec={'fixed narrative film with on-screen production confirmation': ('\\b(?:story\\s+about|story\\s+of|film|feature|dark\\s+comedy|sitcom|short|film\\s+project|film\\s+that|documentary|episode)\\b', '\\b(?:director|an\\s+actor|principal\\s+photography|on\\s+screen|film\\s+shoot|cinema|full\\s+length|film\\s+school|student\\s+film|video\\s+production|film\\s+crew|audience|cast\\s+members|screening|television|produced\\s+by|drama\\s+about|written\\s+and\\s+directed|camera\\s+operators|filmmakers?|cinematogra\\w+|filming|shooting|distribution|script\\s+for\\s+a\\s+film)\\b'), 'concrete fiction or documentary publication': ('\\b(?:a\\s+story\\s+about|a\\s+story\\s+of|novel|book\\s+series|book\\s+of|a\\s+true\\s+story|first\\s+book|anthology|this\\s+book|a\\s+book\\s+that|writers?|literature)\\b', '\\b(?:published|self\\s+published|short\\s+fiction|poetry|nonfiction|writing\\s+a\\s+book|readers|short\\s+stories|illustrated|manuscript|first\\s+novel|bookshops?|bookstores?|fictional\\s+story|true\\s+stories|poems|documentary\\s+photography|written\\s+by|narrated\\s+by|an\\s+emotional\\s+story|during\\s+the\\s+war|coming\\s+of\\s+age|relationship\\s+between|single\\s+mother|young\\s+couple|teenage\\s+girl|growing\\s+up|a\\s+family\\s+of|actual\\s+events|immigrant\\s+family|printed\\s+book|personal\\s+essays)\\b'), 'specific collective or line with named product': ('\\b(?:line\\s+of|collection\\s+of|series\\s+of|set\\s+of|brand\\s+new|design|brand|range|special\\s+edition|launching|a\\s+collection)\\b', '\\b(?:fine\\s+art\\s+prints|screen\\s+printed\\s+posters|hand\\s+painted\\s+ceramics|ceramic\\s+pots|embroidered\\s+patches|trucker\\s+hats|modern\\s+furniture|leather\\s+wallet|leather\\s+goods|sweaters|menswear|leather\\s+bags|purses|fountain\\s+pens|coffee\\s+mugs|earrings|rings\\s+and\\s+necklaces|jewelry|cotton|woven|hand\\s+dyed|wool|workwear|clothing|soft\\s+furnishings|t\\s+shirts|t-shirts|streetwear|interior\\s+decor|fabric|fabrics|shoes|colored\\s+vinyl|bath\\s+bombs|bar\\s+soaps|face\\s+creams|scented\\s+candles|prints\\s+of\\s+my|books\\s+of\\s+poetry|hand\\s+printed|fine\\s+art\\s+photography)\\b'), 'ordinary app or website and specified operation': ('\\b(?:app|application|website|online\\s+platform|mobile\\s+service|social\\s+network|web\\s+service|site|software)\\b', '\\b(?:find\\s+people\\s+nearby|food\\s+delivery|menu\\s+items|buy\\s+local|dish\\s+recipes|sharing\\s+recipes|student\\s+grades|track\\s+your\\s+sleep|form\\s+a\\s+band|your\\s+workout|grocery\\s+stores?|bicycl\\w+\\s+route|learn\\s+to\\s+swim|calculate\\s+fuel|bike\\s+repair|recycle\\s+batteries|lost\\s+pets|organize\\s+your\\s+wardrobe|sell\\s+secondhand|stock\\s+inventory|schedule\\s+interviews|review\\s+restaurants|plan\\s+meals|hairdressers?|personal\\s+trainers?|property\\s+owners|travel\\s+itinerary|language\\s+exchange|foreign\\s+language|learn\\s+english|learn\\s+french|share\\s+music|share\\s+photos|share\\s+photographs|online\\s+appointments?|edit\\s+pictures|budgeting|financial\\s+literacy|collect\\s+donations|schedule\\s+deliveries|shipping\\s+details|online\\s+shopping|automate\\s+invoicing|stream\\s+music)\\b'), 'civil cultural and educational direct service': ('\\b(?:local|community|charity|nonprofit|non-profit|community\\s+center|a\\s+space\\s+for|a\\s+place\\s+for|a\\s+project)\\b', '\\b(?:help\\s+homeless|homeless\\s+people|food\\s+insecurity|food\\s+banks?|free\\s+meals|low\\s+income\\s+families|school\\s+supplies|medical\\s+supplies|hearing\\s+aids|literacy\\s+program|after\\s+school|youth\\s+theatre|youth\\s+theater|youth\\s+choir|symphony\\s+orchestra|community\\s+kitchen|commercial\\s+kitchen|vocational\\s+training|literacy\\s+classes|community\\s+radio|places\\s+to\\s+live|garden\\s+plots|affordable\\s+housing|vegetable\\s+gardens|animal\\s+rescue|disaster\\s+relief|soup\\s+kitchen|support\\s+local\\s+artists|free\\s+art\\s+exhibitions|free\\s+dance\\s+classes|pay\\s+for\\s+rent|operate\\s+a\\s+studio|rehearsal\\s+space|child\\s+care|free\\s+music\\s+lessons)\\b')}
rules=[(k,re.compile(a,re.I),re.compile(b,re.I)) for k,(a,b) in spec.items()]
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
  (root/'pass23-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass23-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass23-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
