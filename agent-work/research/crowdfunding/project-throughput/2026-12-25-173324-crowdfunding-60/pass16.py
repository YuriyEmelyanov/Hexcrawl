"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
guard.update([1329090150,1145953196,42246476,1175852595,266700697,1199144426,319343627,1053821105,1864528049,227259696,2039344600,1351116651,1281875416,1812968026,676897271,604190172,1694047708,648693845,2002600,1427780024,581038833,1355562271,790664332,418138979,570919566,99726374,82281532,637693119,2009338766,425300322,1760484198,50247559,619635932,984235240,954396056,1626021109,142870043,564847376,1534011083,1593454071,1347235371,1229134766,2010490885,1981007750,92220312,858517065,1172228743,1033689019,1935962997,1083949691,1318971276,1769986288,875289909,627457630,651567697,433850910,1343633928,693525785,1326286454,1104077679,773363817,1486663338,70141628,321561383,611397507,1853343474,1978177273,229569093,1816074240,1099249125,956472604,636728627,723945720,69076249,1751801561,1841540304,387680032,1297401258,921089086,1251264630,1870894377,564854071,1948161586,1816897104,1931533611,199615283,1510891885,1156987482,543222137])  # Prior multilingual decisions and ambiguous format holds.
spec={'phone audio camera and computing accessories': ('\\b(?:phone|smartphone|iphone|ipad|tablet|laptop|camera|gopro|headphones|earbuds|microphone|speakers|external\\s+drive|usb|sd\\s+card)\\b', '\\b(?:cradle|dock|battery|charging|charger|cables|cable|magsafe|magnetic\\s+holder|mount|wireless\\s+charging|mounting|windscreen|camera\\s+bag|lens|photography|selfie|bluetooth|portable\\s+power|audio\\s+quality|amplifier|sound\\s+quality|noise\\s+cancelling|noise\\s+canceling|studio\\s+monitors|hands\\s+free|screen\\s+protector|shockproof|carry\\s+case|durability|charging\\s+port)\\b'), 'bicycle automotive or transit device': ('\\b(?:bicycle|bike|cyclists|electric\\s+scooter|car|motorcycle|vehicle|truck|caravan|trailer|scooter|ebike|e-bike|boat|motorbike)\\b', '\\b(?:handlebars?|wheels?|mounting|car\\s+mount|helmets?|tires?|tyres?|batteries|battery|carrying\\s+capacity|rear\\s+rack|suspension|dog\\s+trailer|license\\s+plate|parking\\s+sensor|windshield|cycling|seat\\s+belts?|rooftop|reflective\\s+lights|bike\\s+lock|brakes?|charging\\s+station|pedal\\s+assist|pedals|seat\\s+cushion|garage|headlight)\\b'), 'sport or training item with action': ('\\b(?:golf|workout|fitness|skiing|snowboarding|sports|tennis|soccer|basketball|baseball|swimmers?|swim|hiking|camping|skateboard|snowboard|surfboard|beach|football|runner|gym)\\b', '\\b(?:rackets?|golf\\s+bag|golf\\s+club|golf\\s+clubs|knee\\s+support|elastic\\s+bands|exercise|treadmill|yoga|lose\\s+weight|training|weightlifting|strength|resistance\\s+bands|heart\\s+rate|stretching|workouts|cold\\s+weather|waterproof|insulation|portable\\s+chair|tent|campfire|cooking|sleeping|weatherproof|hiking\\s+backpack|aluminum\\s+poles|foam\\s+cushioning)\\b'), 'pet or infant equipment with detail': ('\\b(?:dogs?|pupp(?:y|ies)|cats?|kittens?|pets?|hamster|bird|childrens?|infants?|newborns?|toddlers?|bab(?:y|ies)|families)\\b', '\\b(?:feeding|dental\\s+health|litter\\s+box|diapers?|stroller|baby\\s+monitor|stain\\s+resistant|food\\s+bowl|kibble|catnip|animal\\s+shelter|rescue\\s+animals|breastfeeding|dog\\s+treat|cat\\s+toy|collar|leash|harness|waste\\s+bags|treats|adopt|pet\\s+carrier|chewing|child\\s+care|breast\\s+milk|stainless\\s+steel\\s+bowl|organic\\s+cotton|potty\\s+training|sleep\\s+training)\\b'), 'craft or home consumable with production method': ('\\b(?:soap|candles?|cleaners?|cleaning|shampoo|lotion|skincare|moisturizer|cosmetics|sunscreen|deodorant|paint|varnish|ceramics|pottery|textiles?|stationery|embroidery|fountain\\s+pen|bags?|wallets?|suitcases?|backpack)\\b', '\\b(?:shea\\s+butter|beeswax|natural\\s+ingredients|skin\\s+care|essential\\s+oils|soap\\s+molds|castile|vegetable\\s+fibers|pigments?|ingredients|scented|lavender|scent\\s+free|hand\\s+stitched|drawstrings?|handmade|hand\\s+sewn|recycled\\s+cotton|soy\\s+wax|foldable|washable|compostable|leather|ceramic\\s+glaze|embossing|cotton|wood|hemp|wax|waterproof|fine\\s+point|ink\\s+cartridges)\\b')}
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
  (root/'pass16-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass16-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass16-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
