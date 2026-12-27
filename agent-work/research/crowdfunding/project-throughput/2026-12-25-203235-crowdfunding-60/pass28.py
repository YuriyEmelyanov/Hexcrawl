"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth','twentyfirst'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
guard.update({69599761,951977902,1513251023,367189175,23072459,1401383590,1071970138,105167111,1302942954,2110224454,507495364,1172480558,2095993046,951116474,1862214204,1160249093,813210292,310741557,1316024846,1014983448,809459785,1149663996,683893796,471544381,1205533158,989978659,44885348,2130296226,1714244631,265165895,559500478,1447594983,862464069,830756671,1591924761,1157999554,957033876,578084397,1860204289,2101298968,1253266737,1152757070,2124569771,2011999295,1105595725,722126711,549363933,1146522787,859930991,1307622700,765306013,1954297082,914477207,644153974,1717120221,479502699,2502941,681497660,1096706663,856004690,1574283331,852534658,1789843890,1890731947,1356091390,1915781764,1870794276,2021355203,1638562722,555896655,1272305408,946552870,1921432812,114077566,298194960,1850710515,1526620747,1683085715,1973617786,1242317779,895108543,1342943862,79873818,1334385802,465038524,791499756,1839412554,756531686,158897499,1422465288,929511556,1143876585,1431215435,170691598,978720113,1237505203,1678883624,1608540,2133703291,667631543,2007043776,415829290,206412477,538594865,1194403381,1266913513,1195721816,258775019,1810766428,747325434,366825329,1493259412,2028674521,1919903296,550838727,269187739,1300752116,1278183735,670979936,1646835712,1784381934,236084434,1173490022,315227699,1982323446,311668903,133177241,340816119,1052977594,1174369498,541751084,1402949612,290725281,1339401955,252924151,1177654139,1849007112,276534835,2076913161,1547684157,1020877136,383125736,973250444,1914120683,712719319,355619032,716713697,352085158,971945328,228466919,1304177241,783587828,798932364,1472485614,1285102503,2097278710,1945300634,1915206055,573064245,449142745,622973079,1236007624,1378985417,1518944526,433892258,1235515347,1963059655,1162290594,366948790,760981967,1651427949,511243324,451007306,1580492447,1497988208,562667022,1664099417,299343931,1236867032,195334357,1283596428,778111623,203237444,821471347,1591846874,1353123036,1477234304,1771639378,899508512,773907156,779632899,1465655882,1025487753,66815668,62687417,1859143458,44980240,1360121043,411619706,570646891,1032389544,1014453661,2147383497,550059050,864001782,351437856,790150402,2030447146,768117879,869512518,1791381914,1074940599,1570800348,493004115,1738534187,717767367,1094663260,1923274471,1981423901,887815425,485854204,591919273,1695116761,1371864135,152302659,1039766947,920996916,1933130173,1954842310,868706206,882158456,860029706,1522602370,2077005152,2091454590,1732365275,2111807959,1590916995,605319759,230999411,275989727,2056960737,1200958640,601344674,749199202,1047090862,1324382103,1684990031,1956175932,1989087233,1003120141,1809881480,398247414,1136269665,1105429547,1703111748,1140091200,107021697,322345332,275982228,2132249066,2133809448,239917510,1305932926,600235177,348846215,548076217,1247918350,904122321,1235605132,2018114888,312433708,109092171,481885442,1016308715,175368877,1686257348,1340591437,301403758,163110210,1618409706,1771043625,1013256991,2131492754,293946817,1367391258,1231355766,654162930,616062899,1736625681,768357739,1947709403,162732736,2102259101,1939703107,1933133823,1422096718,353514837,826934513,1992236527,834999821,650240107,1656699857,975821651,1275177266,1035052345,1506581078,839406465,1247475235,839876680,694561313,1689442504,999142859,613347864,1592801577,1608372526,1720485484,1660778196,621951369,1303791284,1454319505,1526519055,313978772,1901327027,1402089266,951765337,1383298312,1319504875,367730222,1236763635,836469231,1510557571,1874265358,1776264241,1795313487,684535554,1099606499,394514747,727403529,415507306,502770331,572644955,594537339,1417525801,1889436883,1441650195,637287045,1770041374,707680,1957099878,597355637,83222289,1312786662,1116837659,1900431636,437662970,245068643,416326789,1563129309,1209184373,333999392,661064724,1118682751,2121326099,1754411082,1883692322,1291191514,753533705,797255065,451415039,61767679,954367076,935130337,779854444,2091783931,1213963250,500264284,108009695,649240706,2087403457,1004969416,868882088,692070979,589862974,1254900757,1336152896,1136838161,234573913,1501683276,1420139484,1506748951,1221332917,1280392641,1324429195,2136550641,1977712791,259711675,1343256885,665746286,1937350946,1069205748,1369160277,1146918})  # Hold ambiguous offers and avoid overlap with preceding batch.
spec=json.loads((root/'pass28_spec.json').read_text())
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
   groups=rules.get(c)
   if not groups:continue
   hit=next(((label,m) for label,rx in groups if (m:=rx.search(p))),None)
   if not hit:continue
   tag,match=hit
   req=r"\b(?:designed?|protect\w*|build\w*|made|make|receive|deliver\w*|produce\w*|store|carr\w*|handcrafted|custom|personalized|reusable|refill\w*|portable|simple|unique|manufactur\w*|support|improv\w*|develop\w*|new|feature\w*|introduc\w*|helps|use|allow\w*|dishwasher|fabric|material|pockets?|steel|wood|sustainable|durable|fits?)\b"
   cue=re.search(req,p,re.I) if c.startswith(('design/','technology/')) else None
   if c.startswith(('design/','technology/')) and not cue:continue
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
  (root/'pass28-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass28-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass28-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
