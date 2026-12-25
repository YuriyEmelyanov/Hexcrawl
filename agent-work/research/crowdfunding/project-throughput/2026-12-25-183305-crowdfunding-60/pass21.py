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
guard.update({231060835,2112510300,627433416,510688093})  # Hold ambiguous offers or a coincidental text match.
spec={'household construction maintenance or energy': ('\\b(?:home|household|house|apartment|building|roof|solar|heat\\s+pump|heater|air\\s+conditioning|air\\s+conditioner|home\\s+power|radiator|workshop|garage|toolbox|woodworking|workbench|home\\s+security|security\\s+camera|door|window|locks?)\\b', '\\b(?:electricity\\s+use|energy\\s+efficient|solar\\s+panels|roof\\s+tiles|energy\\s+bills|ventilation|battery\\s+storage|portable\\s+power|heating\\s+costs|lighting\\s+installation|radiant\\s+heat|radiator|air\\s+flow|weather\\s+stripping|storm\\s+damage|home\\s+repairs|door\\s+frames|floorboards|water\\s+leak|woodworking\\s+projects|drill\\s+bits|tool\\s+storage|screwdriver|wall\\s+socket|electric\\s+meter|carbon\\s+monoxide|smoke\\s+alarm|deadbolt|doorbell|motion\\s+sensor|light\\s+fixture)\\b'), 'commerce app with concrete ordinary task': ('\\b(?:website|web\\s+site|application|app|online\\s+platform|software|service|marketplace|digital\\s+platform|mobile\\s+platform|mobile\\s+phone)\\b', '\\b(?:grocery\\s+delivery|grocery\\s+list|plan\\s+a\\s+trip|flight\\s+bookings|flight\\s+tickets|ticket\\s+prices|find\\s+accommodation|book\\s+a\\s+room|job\\s+search|job\\s+seekers|find\\s+a\\s+job|recruitment|online\\s+tutoring|rent\\s+a\\s+car|sell\\s+clothes|find\\s+a\\s+roommate|dating\\s+app|match\\s+singles|find\\s+a\\s+parking\\s+spot|earn\\s+extra\\s+money|manage\\s+personal\\s+finances|track\\s+your\\s+expenses|track\\s+your\\s+spending|money\\s+transfer|pay\\s+your\\s+bills|measure\\s+your\\s+waste|restaurant\\s+reservations|order\\s+food|learn\\s+to\\s+cook|find\\s+local\\s+restaurants|track\\s+nutrition|manage\\s+medical\\s+records|mental\\s+health\\s+support|track\\s+habits|find\\s+tutors|grocery\\s+shopping|meal\\s+planning|vehicle\\s+rental|real\\s+estate)\\b'), 'production of environment or industrial work': ('\\b(?:water|irrigation|waste|construction|factory|warehouse|commercial|vehicle|truck|farm|farming|engineering|electric|industrial|concrete|worksite|manufactur\\w+|production\\s+line)\\b', '\\b(?:air\\s+pollution|tap\\s+water|water\\s+pressure|water\\s+quality|water\\s+purif\\w+|wastewater|treated\\s+water|rain\\s+runoff|water\\s+collection|rainwater\\s+harvesting|filtration|contamination|industrial\\s+waste|food\\s+waste|recycling\\s+facility|scrap\\s+metal|recycled\\s+plastic|construction\\s+materials|rebar|cement|broken\\s+machinery|robotic\\s+arm|cnc\\s+machine|automation|assembly\\s+line|freight|logistics|repair\\s+parts|shipping\\s+container|manufacturing\\s+process|foundation|industrial\\s+grade|steel\\s+frame|forklift|rechargeable\\s+battery|electric\\s+generator|farm\\s+equipment|crop\\s+yields|animal\\s+feed)\\b'), 'physical artwork or collected object explicitly authored': ('\\b(?:painting|art\\s+print|art\\s+prints|art\\s+book|artwork|reproduction|portrait|artwork\\s+series|fine\\s+art|art\\s+show|screen\\s+printing|artist|illustra\\w+|original\\s+works|photographic\\s+prints|photo\\s+prints|etchings?|glasswork|sculpture|wood\\s+carvings?)\\b', '\\b(?:watercolou?rs?|giclee|screen\\s+print|linocuts?|lithogra\\w+|oil\\s+on\\s+canvas|wall\\s+hanging|fine\\s+art\\s+paper|letterpress|silkscreen|bas\\s+relief|portrait\\s+series|exhibition|hand\\s+color\\w+|hand\\s+print\\w+|woodblock|ink\\s+drawings?|archival\\s+paper|collector\\s+edition|art\\s+gallery|art\\s+festival|numbered\\s+prints|museum\\s+exhibition|large\\s+canvases|acrylic\\s+painting|gallery\\s+exhibitions|clay\\s+sculptures)\\b'), 'explicit pet life or childcare venture': ('\\b(?:baby|babies|toddler|toddlers|newborns?|childcare|nursery|daycare|pet|pets|dog|dogs|cat|cats|animals|children)\\b', '\\b(?:stroller|playpen|breast\\s+pump|baby\\s+bottle|baby\\s+formula|nursing\\s+pillow|bassinets?|cribs?|babysitting|parenting\\s+support|family\\s+daycare|child\\s+development|training\\s+collar|dog\\s+food|dog\\s+training|pet\\s+food|dog\\s+toys|dog\\s+collars|pet\\s+shelter|dog\\s+rescue|animal\\s+sanctuary|veterinary\\s+care|cat\\s+litter|cat\\s+furniture|litter\\s+trays?|cat\\s+toys|cat\\s+treats|pet\\s+adoption|rescue\\s+dogs|veterinarian)\\b')}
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
  (root/'pass21-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass21-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass21-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
