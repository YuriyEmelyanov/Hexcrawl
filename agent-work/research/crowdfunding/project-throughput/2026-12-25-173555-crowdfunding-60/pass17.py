"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
guard.update({1350415868,54170068,506039732,1223083583,922520586,238565516,985168794})  # Hold ambiguous merchandise or titles not corroborated by the pitch.
spec={'formal education material on specified subject': ('\\b(?:teachers?|students?|classroom|lesson|education|educational|school|flashcards?|worksheets?|study\\s+guide|course|class|curriculum|workshops)\\b', '\\b(?:multiplication|division|chemistry|biology|physics|piano|guitar|learning\\s+to\\s+read|learn\\s+to\\s+read|spelling|reading\\s+comprehension|special\\s+education|phonics|algebra|geometry|vocabulary|standardized\\s+tests|language\\s+immersion|seminars|english\\s+grammar|mandarin\\s+chinese|dance\\s+class|coding\\s+class|introductory\\s+programming|sewing\\s+class|handwriting|handwriting\\s+practice|spanish\\s+language|bookkeeping|teacher\\s+training)\\b'), 'home brewing or cooking equipment': ('\\b(?:kitchen|baking|cooking|coffee|beer|brewing|cutlery|serving|dinner|knife|sauces|food|catering|sushi|pasta|pizza|barbecue|grill)\\b', '\\b(?:kitchen\\s+use|plates|spoons|forks|kitchenware|mixing\\s+bowls|flatware|pressure\\s+cooker|cookware|frying\\s+pan|nonstick|cast\\s+iron|food\\s+safe|bakeware|blades|knife\\s+sharpener|portable\\s+stove|cooking\\s+surface|temperature\\s+control|bottle\\s+caps|coffee\\s+filter|filter\\s+basket|grinder|thermometer|reusable\\s+container|dishwashing|dishwasher|dinnerware|air\\s+fryer|refrigerator|bottle\\s+opener|flavour\\s+infusion)\\b'), 'home garden farming or plant supplies': ('\\b(?:garden|gardening|greenhouse|farming|aquaponics|gardeners?|plants?|seedlings?|compost|vegetables|herbs)\\b', '\\b(?:planting|irrigation|watering|nutrients|hydroponic|hydroponics|fertili[sz]er|drip\\s+irrigation|potting\\s+soil|plant\\s+pots|seed\\s+trays|germination|sprinkler|water\\s+reservoir|removes\\s+weeds|grows|drain\\s+holes|drainage|grow\\s+lights|garden\\s+beds|soil|mulch|food\\s+scraps|yard\\s+waste|plant\\s+waterer)\\b'), 'photography publication exhibition or service': ('\\b(?:photography|photographer|photographic|photographs|photo\\s+book|portraits?|cameras?|portraits)\\b', '\\b(?:gallery\\s+exhibition|exhibit|prints|prints\\s+on|signed\\s+prints|large\\s+format|black\\s+and\\s+white|color\\s+photography|portrait\\s+sittings|photo\\s+sessions|analog|long\\s+exposure|landscape\\s+images|architectural\\s+photography|wildlife\\s+photography|street\\s+photography|photojournalism|fine\\s+art\\s+photography|35mm\\s+film|camera\\s+rental|exhibition\\s+space|photo\\s+prints|film\\s+processing|darkroom)\\b'), 'named sound device or live technique': ('\\b(?:guitar|electric\\s+guitar|bass\\s+guitar|drums|pedals|headphone|audio|synth|synthesi[sz]er|piano|organ|recording|vinyl|turntable|instrument|speaker|microphone)\\b', '\\b(?:pedalboard|pickup|pickups|analog\\s+audio|analogue\\s+audio|vinyl\\s+playback|sound\\s+recording|dynamic\\s+microphone|amplifier|headphone\\s+amp|cartridge|record\\s+player|sound\\s+output|tone\\s+control|stereo|string\\s+gauge|audio\\s+recording|sound\\s+production|music\\s+performance|bass\\s+frequencies|preamplifier|audio\\s+interface|acoustic|cymbals|drum\\s+sticks|recording\\s+equipment)\\b'), 'ordinary textile or accessory form': ('\\b(?:belts?|backpacks?|socks|leggings|jackets?|shirts?|hoodies?|purses?|garments?|tote|bikinis?|bathing\\s+suit|fabric|hats?|caps?|scarves|ties|t.?shirts?|dresses|jeans|slippers)\\b', '\\b(?:breathable|water\\s+repellent|insulated|zipper|zippers|fabric|knit|hand\\s+knit|hand\\s+knitting|handcrafted|texture|organic\\s+cotton|thread|seam|seams|machine\\s+wash|adjustable\\s+straps|design\\s+details|button|button\\s+closure|rainproof|tear\\s+resistance|lycra|spandex|nylon|reversible|sewed|detachable\\s+lining|water\\s+resistant)\\b')}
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
  (root/'pass17-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass17-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass17-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
