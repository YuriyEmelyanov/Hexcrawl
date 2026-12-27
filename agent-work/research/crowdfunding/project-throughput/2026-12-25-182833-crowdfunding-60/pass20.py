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
guard.update({33723338,238775850,1849084297,261434303,752497780,1469654901,1469654900,743162253,471238287,1752218603,977458922,359515910,245890035,866109471,451963302,1866696968,1982038442,867009573,838657591,118124978,1292331169,1632642176,803551357,129286228,417510455,1758147303,915299055,1554369761,1368524254,573976149,1306709807,615026359,1463302419,241123683,1159895601,2011955986,610054876,597889137,548971068,2131416746,1607707115,477977300,868637278,51869948,1333256919,774154298,2108358868,115899101,1618044967,1545297646,1199724275,858266266,690831999,1049023038,328705848,2033399697,1984638605,1659285635,1850834797,1164326094,1491054251,573839573,103061268,435638700,922110103,312726880,1988906982,1129299763,73754867,66376892,1087225519,932360401,625161470,2136171871,1321868642,1809663025,1407548764,521119747,344315592,5141767,1961049069,1799424930,181964970,1337756431,54762650,1607993000,374574678,897097427,724855953,610298878,1854167194,414459206,2143594036,1380327222,1995867067,2083071916,504767301,563647595,1845641225,2081339431,701819622,1984058653,30057540,412746931,1482066829,560375189,1266169901,515006721,1843147635,658127637,1910229910,1091807705,1822952335,1867528156,614752679,204306501,317585319,325506495,1162858808,2146846561,1664531251,953493390,1635077269,180937235,850297021,92467070,704666649,611965988,1146220305,1612627990,783607310,616320844,1962721414,1832263498,1297127043,985647003,1290168222,270528190,1860278999,1442538476,1283125090,1752559382,65528069,9077675,44190490,702344137,15951340,1313581058,1390412787,1068721648,2107205932,1760467032,1232544989,877472960,2851398,1979975775,102232431,602539198,1816915704,1861566043,1492034914,845480117,1276595117,910786180,55316269,281443154,2111407493,1225634077,757892637,142862700,1499188155,1126706036,504708793,696184719,2021167713,1138332229,1872668408,2000814325,953360992,1309593051,311950709,503222937,1477406815,1169410143,1903296574,772099843,1314394808,2074742734,1785324645,856871511,1128950461,664911442,1797773350,1961534771,1425166016,1111593063,1021734011,892852463,426126936,214490789,1558885003,1014164299,515628312,503818713,1121285676,1534727409,290690898,74204818,701772814,1953784100,148114203,1245685527,55945972,2061917929,1220074162,1804704302,2041101466,1319379220,1185426788,914548011,82768244,361766073,489442387,1365483968,8306200,1563321141,262873861,244788363,1976659428,1298529533,851489386,1913102121,1478755301,1811295133,1973017454,856363934,2039947568,1625936962,592932526,1438763277,1431829524,797549259,1570798025,1959285671,1323444883,1794401839,1289984054,980846249,885621297,1226318575,202159967,1513184701,1471073659,391414426,1973101569,1972239324,2026166480,49628499,2079785043,992000384,1623665541,1920716499,522907695,1639622102,1436549455,611221618,275128942,205977404,904612196,762214149,1097631483,1189668156,1823122186,831163830,50136623,258222125,206712359,764685592,584365113,181142136,1093735514,972753017,39290288,1143588830,881565710,828923998,372088859,834940390,38837276,1605286859,176244891,140088140,1142239137,361762671,1407033519,828932564,1614651064,1909946132,697124046,441054811,1816781702,1173161237,764911001,622274017,1529110312,705072418,824270464,1368088464,1614894027,1512491642,1338022598,985239792,2066155317,1490995137,143458174,190395490,1003763790,9668011,1478270133,1847643168,1570997494,1580312096,558147596,217077785,371489016,1812443835,1658522153,1105480503,429619738,1475781540,691915195,584610686,343108187,1536441559,844036367,2130758800,580704333,492640987,1345552895,1480702496,935858024,2063727973,1803843775,1235362166,2074335547,703105596,1176632980,979878674,1807215269,354514490,40229782,448964339,2010043001,2138908408,1327846564,847619417,44301399,255881656,1688395563,164079543,1246040060,1539750598,1232701580,1795136711,412639218,95428754,651449909,1832837062,1878398233,1950168447,755447307,935759691,1922158178,1574987645,2052539717,1767743851,2117936642,1924329639,1188212721,1022054445,205223225,2094666192,13485206,1191183224,1920889584,2135859455,418275806,1907039118,631582189,886858690,871073610,272503979,928933014,446111952,895555088,12062552,1892349577,77635504,1843459747,1639523219,1295464526,182322051})  # Hold ambiguous game and component formats, and avoid prior batch overlap.
spec={'digital driving sport or action genre': ('\\b(?:racing|rally|motorsport|drifting|shooter|shooting|football|soccer|basketball|wrestling|bowling|motocross|flight|fighting|sports|driving|baseball|kart\\s+racing|pinball|skating|hockey)\\b', '\\b(?:for\\s+pc|for\\s+mobile|for\\s+iphone|for\\s+android|for\\s+steam|for\\s+xbox|for\\s+windows|for\\s+mac|video\\s+game|videogame|computer\\s+game|mobile\\s+game|arcade\\s+game|arcade\\s+cabinet|simulation|simulator|fast\\s+paced\\s+action|controller\\s+support|multiplayer\\s+online|screen|on\\s+steam|on\\s+android|keyboard\\s+controls|joypad|nintendo\\s+switch)\\b'), 'fixed digital puzzle or screen platforming': ('\\b(?:puzzle\\s+platformer|platformer|arcade\\s+platformer|platform\\s+game|puzzle\\s+solving|retro\\s+platform|color\\s+matching|physics\\s+puzzle|arcade\\s+style|side.scrolling|pixel.art|puzzle\\s+game|logic\\s+puzzle|tile\\s+matching|block\\s+breaking|puzzle\\s+adventure|space\\s+shooter|jump\\s+and\\s+run|puzzle\\s+app|tower\\s+defense)\\b', '\\b(?:ios|android|steam|xbox|playstation|nintendo|dreamcast|linux|macos|windows|mobile\\s+game|gameboy|game\\s+boy|on\\s+pc|pc\\s+game|video\\s+game|videogame|2d|3d\\s+platformer|levels|high\\s+score|boss\\s+fights|controller|video\\s+games)\\b'), 'physical standard cards or dedicated gambling components': ('\\b(?:playing\\s+cards?|poker|texas\\s+hold.em|cardistry|blackjack|cribbage|bridge)\\b', '\\b(?:uspcc|cartamundi|bicycle\\s+stock|tuck\\s+box|aces|poker\\s+players?|poker\\s+deck|dealer\\s+button|chips|full\\s+deck|two\\s+jokers|jokers|52\\s+cards|casino\\s+grade|four\\s+suits|court\\s+cards|standard\\s+cards|card\\s+backs|printed\\s+deck|classic\\s+deck|poker\\s+chips|felt\\s+top|shuffle|pips|shuffleboard)\\b')}
rules=[(k,re.compile(a,re.I),re.compile(b,re.I)) for k,(a,b) in spec.items()]
risk=re.compile(r"\b(?:role[ -]?play\w*|ttrpg|rpg\w*|ttrpgs|hex\w*|scenario design|game masters?|rpgmaker|dm screen|foundry vtt|hexagons|grid[ -]based|maps?|mapmaker|overworld|regions?|overland|wilderness|dungeon\w*|campaigns?|cartograph\w*|sandbox|world[ -]?build\w*|world map|procedural|legends?|tabletop rpg|world generator|character sheets?|character creation|miniatures?|relau?nch|boardgame|board game|print.and.play|vr board)\b",re.I)
def norm(p):
 return ' '.join(re.findall(r"[^\W_]+",p.casefold()))
def main():
 matches,held=defaultdict(list),set()
 with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
  for i,ar,ix,day,t,p,c in db.execute('select * from witness'):
   if i in guard: continue
   txt=t+' '+p
   if any(x.search(txt) for x in (risk,MIX)):
    held.add(i);continue
   if len(p.split())<9 or norm(t)==norm(p):continue
   for tag,a,b in rules:
    e=a.search(p) or a.search(t)
    if not e:continue
    q=next((x for x in b.finditer(p) if x.group().casefold() not in e.group().casefold() and e.group().casefold() not in x.group().casefold()),None)
    if q and (not tag.startswith('digital driving') or re.search(r"\b(?:game|simulator|arcade)\b",p,re.I)) and (not tag.startswith('fixed digital') or re.search(r"\b(?:steam|ios|android|xbox|pc|nintendo|mobile|playstation|video[ -]?game|windows|levels|controller)\b",p,re.I)):
     matches[i].append((ar,ix,day,t,p,c,tag,e.group()+' | '+q.group()))
     break
  sigs=defaultdict(set)
  for i,p in db.execute('select id,pitch from witness'):
   if i in matches: sigs[norm(p)].add(i)
  for i,p in db.execute('select id,pitch from witness'):
   q=norm(p)
   if q in sigs:sigs[q].add(i)
  alias={i for ids in sigs.values() if len(ids)>1 for i in ids}
  (root/'pass20-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass20-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass20-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
