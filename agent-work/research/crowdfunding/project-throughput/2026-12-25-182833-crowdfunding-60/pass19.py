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
guard.update({263860560,1445059711,1172142537,977282637,656034023,866109471,451963302,1866696968,1982038442,867009573,838657591,118124978,1292331169,1632642176,803551357,129286228,417510455,1758147303,915299055,1554369761,1368524254,573976149,1306709807,615026359,1463302419,241123683,1159895601,2011955986,610054876,597889137,548971068,2131416746,1607707115,477977300,868637278,51869948,1333256919,774154298,2108358868,115899101,1618044967,1545297646,1199724275,858266266,690831999,1049023038,328705848,2033399697,1984638605,1659285635,1850834797,1164326094,1491054251,1032081837,573839573,103061268,435638700,922110103,312726880,1988906982,1129299763,73754867,66376892,1087225519,932360401,625161470,2136171871,1321868642,1809663025,1407548764,521119747,344315592,5141767,1961049069,1799424930,181964970,1337756431,54762650,1607993000,374574678,897097427,724855953,610298878,1854167194,414459206,2143594036,1380327222,1995867067,2083071916,504767301,563647595,1845641225,2081339431,701819622,1984058653,30057540,412746931,1482066829,560375189,1266169901,515006721,1843147635,658127637,1910229910,1091807705,1822952335,1867528156,614752679,204306501,317585319,325506495,1162858808,2146846561,1664531251,953493390,1635077269,180937235,850297021,92467070,704666649,611965988,1146220305,1612627990,783607310,616320844,1962721414,1832263498,1297127043,985647003,1290168222,270528190,1860278999,2070384208,1442538476,1283125090,1752559382,65528069,9077675,44190490,702344137,15951340,1313581058,1390412787,1068721648,2107205932,1760467032,1232544989,877472960,1128957804,640465348,2851398,871711462,1979975775})  # Hold ambiguous offers and avoid overlap with the explicit-action batch.
spec={'live venue with performance or booking detail': ('\\b(?:theater|theatre|circus|ballet|playhouse|concert\\s+hall|live\\s+music\\s+venue|opera|art\\s+center|stage\\s+performance|music\\s+festival|concert|spoken\\s+word|cabaret|dance\\s+troupe|dance\\s+studio|performance\\s+venue|film\\s+festival|comedy\\s+club|music\\s+showcase)\\b', '\\b(?:tickets|audience|performers|sound\\s+system|sound\\s+check|venue|rehearsal|costumes|sets\\s+and\\s+props|tour\\s+dates|live\\s+bands|music\\s+lineup|showtimes|opera\\s+singers|chamber\\s+music|dancers|choreography|dance\\s+class|stage\\s+lights|seating|actors|floorboards|auditorium|theater\\s+seats|classical\\s+music)\\b'), 'food producer with flavor or packaging': ('\\b(?:beans|food|breakfast|lunch|takeout|dinner|soups?|snacks?|beverages?|energy\\s+bars?|chocolate\\s+bars?|protein\\s+bars?|kombucha|popcorn|ice\\s+cream|gelato|yogurt|popsicles|puddings?|granola|pepper|cider|coffee|beer|wine|tea|spirits|cakes|bakery|baked\\s+goods|syrup|honey|hard\\s+cider|juice|cocktail|liquor|teas|peppers)\\b', '\\b(?:sugars?|grain|fruit|vanilla|chocolate|milk|roasted|ground\\s+coffee|hops|barley|flavo[u]?rs?|tasting|packaging|nutri\\w+|blends?|bottling|brewed|brewery|vineyard|distilled|distillery|raw|baked|served|cooking|ingredient|ingredients|fresher|oats|apples|cinnamon|cook|preservatives|vegan|chef|a\\s+cup\\s+of|hot\\s+or\\s+cold|stronger\\s+coffee|farm\\s+grown)\\b'), 'finished wall craft or decor': ('\\b(?:lamp|shade|wall\\s+decor|wall\\s+art|sculpture|woodwork|stained\\s+glass|plant\\s+pot|home\\s+decor|interior\\s+decor|home\\s+accessories|art\\s+pieces|art\\s+prints|custom\\s+art|framing|wood\\s+carving|ceramics|pottery|porcelain|tableware|centerpiece|home\\s+lighting|blanket|duvet|pillow|bedding|cushion|curtain|wall\\s+clock)\\b', '\\b(?:handcrafted|glazed|ceramic|hand-painted|painted\\s+by\\s+hand|hand\\s+painted|marble|on\\s+canvas|acrylic|pottery\\s+wheel|woodworking|hand\\s+blown|wooden|material|bed\\s+linen|brass|heat\\s+treated|hand\\s+sewn|fired|casting|oil\\s+paint|linen|cotton|woven|dimmable|interior\\s+design|recycled\\s+materials|clay|washable|lighting)\\b'), 'shop hospitality or facility investment': ('\\b(?:store|salon|shop|restaurant|caf[eé]|market|food\\s+truck|barbershop|garage|museum|winery|bookstore|daycare|food\\s+court|bike\\s+shop|boutique|gallery|yoga\\s+studio|workspace|community\\s+center)\\b', '\\b(?:zoning|venue\\s+rent|retail\\s+space|commercial\\s+lease|kitchen\\s+equipment|rental\\s+unit|opening\\s+hours|interior\\s+renovation|plumbing|renovate|real\\s+estate|reopen\\s+our\\s+doors|new\\s+building|rent\\s+the\\s+space|lease\\s+the|rebuild\\s+our|rent\\s+a\\s+space|coffee\\s+shop|community\\s+center|painting\\s+walls|flooring|rent\\s+and\\s+utilities|kitchen\\s+staff|building\\s+costs|hiring\\s+staff|seating\\s+area)\\b'), 'event or publication for a distinct real-world hobby': ('\\b(?:documentary|series|book|film|podcast|diary|interviews?|magazine|newsletter|blog|film\\s+project|workshop|class|tour|exhibition|festival)\\b', '\\b(?:car\\s+restoration|model\\s+railroads?|model\\s+trains|stamp\\s+collecting|bird\\s+watching|birdwatching|ornithology|urban\\s+farming|gardening|home\\s+canning|flower\\s+arranging|emergency\\s+medicine|local\\s+elections|criminal\\s+justice|amateur\\s+astronomy|scientific\\s+outreach|architecture|hand\\s+lettering|handwriting|calligraphy|interior\\s+design|nature\\s+photography|photojournalism|classical\\s+music|jazz\\s+music|music\\s+theory|knitting|sewing|textile\\s+design|climate\\s+change|civil\\s+rights|animal\\s+welfare|vegan\\s+cooking|family\\s+recipes|genealogy|public\\s+transit|street\\s+photography)\\b')}
rules=[(k,re.compile(a,re.I),re.compile(b,re.I)) for k,(a,b) in spec.items()]
risk=re.compile(r'\b(?:game[rs]?|games|gaming|rpg\w*|fantasy|lore|maps?|worlds?|saga|dice|alternate reality|choose your own|cosplay|interactive|cardgame\w*|mahjong|roleplaying|art.p[gq]|real.time battles|virtual reality|augmented reality|conan|dragon\w*|magical|magic|post.apocalyptic|miniatur\w+|zines?|holographic|collectibles|relaunch|re[- ]launch|second attempt)\b',re.I)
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
   if not re.search(r'\b(?:our|we|my|create|design\w*|make|creating|launch|fund|introducing|allows|a new|this|first|helps|using|crafted|built|made|patented|product|handmade|functional|gives|holds|mounts)\b',p,re.I):continue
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
  (root/'pass19-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass19-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass19-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
