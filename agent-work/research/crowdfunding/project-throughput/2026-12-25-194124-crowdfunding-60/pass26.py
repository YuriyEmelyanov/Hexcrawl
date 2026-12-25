"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
spec={'fashion/apparel': ('specified apparel product', 'shirts?|t shirts?|clothing line|streetwear|socks|underwear|pants|trousers|menswear|blouse|dresses|sweaters|leggings|jackets|hoodies|embroidery|fabrics?|bras?|garments?|sleepwear|activewear|swimwear|jeans'), 'fashion/accessories': ('specific physical accessory', 'handbags?|wallets?|sunglasses|scarf|scarves|backpacks?|leather goods|belt buckles?|purses|footwear|earrings|pocket squares?|handmade bow ties|necklaces|timepieces?|watch straps'), 'fashion/ready-to-wear': ('ready-made garment collection', 'clothing line|dress|shirt|socks|underwear|garments?|jackets?|streetwear|casualwear|hoodies|skirt|pants|sweatshirt|cotton|fabrics?|tailored|shoes'), 'fashion/childrenswear': ('named child garment', 'clothing|dress|garment|underwear|onesie|hat|socks|cotton|hoodies|leggings|diapers|baby clothes'), 'art/painting': ('painting or display medium', 'hand painting|oil painting|canvas|oils?|acrylic|brushwork|exhibit\\w*|gallery|watercolou?rs?|paintings?|hand painted|painted by|brush strokes|canvas prints'), 'art/sculpture': ('physical sculpture medium', 'sculptur\\w+|bronze|kiln|clay|wood carving|chisel|foundry|stainless steel|stone carving|wooden|moulds?|plaster|cast in|steel|ceramic'), 'art/public art': ('physical public artwork or action', 'mural|public art|public display|art installation|public sculpture|painting|street art|on a wall|public space|giant sculpture|community art|wall painting|statue'), 'art/installations': ('site-specific physical artwork', 'sculpture|art installation|visitors|gallery|exhibition|space and light|public art|gallery space|museum|visual installation'), 'crafts/woodworking': ('named work of wood', 'wooden|handcrafted|hardwood|timber|table|furniture|oak|woodcraft|woodwork|walnut|carving|sawmill|shelves|drawer|custom wood|reclaimed wood'), 'crafts/stationery': ('specific stationery product', 'greeting cards?|notebooks?|journals?|fountain pens?|inks?|letterpress|stationery|gift cards?|wrapping paper|printed postcards?|envelopes?|planners?|pens?'), 'crafts/printing': ('fixed physical print medium', 'screen prints?|letterpress|linocuts?|prints?|paper|printing press|giclee|silkscreen|printed copies|hand printed|printing'), 'publishing/art books': ('physical publication and art feature', 'watercolou?rs?|fine art|artwork|illustrated book|artists?|illustrations?|prints?|museum|poster art|paintings?|sketchbook|photography|drawing|colour plates?|color plates?'), 'publishing/periodicals': ('fixed serial publication', 'magazine|editions?|journal|subscription|printed|publication|newspaper|issue number|literary|issue of'), 'publishing/calendars': ('physical calendar content', 'calendar|monthly planner|dates|daily planning|12 months|illustrations|desk calendar|wall calendar|month calendar|photographs'), 'publishing/literary journals': ('fixed literary journal content', 'short fiction|poetry|literary journal|poets|writers|non fiction|fiction|submissions|manuscript|printed book|essay|author interviews'), 'publishing/radio & podcasts': ('specified broadcast product', 'podcast|radio show|interview|radio programme|broadcast|on air|listeners|weekly show|sound recordings?|hosted by|recording|episodes?'), 'journalism/print': ('specific journalism publication', 'newspaper|news magazine|investigative reporting|local news|reporting|print edition|publication|newsletter|editorial|on paper'), 'journalism/audio': ('audio reporting or radio broadcast', 'podcasts?|episodes?|audio interviews?|radio broadcast|listeners|hosting|recording|radio show|on air'), 'theater/plays': ('staged theater and rehearsal', 'playwright|playwriting|staged|stage|theatre|theater|actors|rehears\\w*|cast|performances?|scenery|drama|monologue|costumes|show'), 'theater/festivals': ('staged festival and performances', 'performance|performances|actors?|stage|rehearsal|theater|theatre|fringe festival|ticket|live show|playwrights?|theater companies|festival goers'), 'dance/performances': ('staged dance and performer', 'contemporary dance|dance performance|dancers?|choreographer|ballet|live show|dance studio|rehearsals?|choreograph\\w+|flamenco|salsa|dance work'), 'photography/fine art': ('fine art photographic presentation', 'photographs|fine art|prints|on canvas|exhibition|photo printing|photo book|framed|photos|exhibit|gallery'), 'technology/camera equipment': ('identified photo camera equipment', 'camera lens|cameras?|lens|lenses|camera mounts?|camera gear|dslr|camera tripod|monopod|camera rig|gopro|camera strap|photographers?|photo studio|filmmakers?'), 'technology/sound': ('audio equipment and reproduction', 'audio|speakers?|microphones?|headphones?|digital recorder|sound systems?|turntable|subwoofers?|mixing console|music recording|studio recording|equalizer|guitar amp|hi fi')}
rules={k:(label,re.compile(r"\b(?:"+term+r")\b",re.I)) for k,(label,term) in spec.items()}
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
   rule=rules.get(c)
   if not rule:continue
   tag,pattern=rule
   match=pattern.search(p)
   if not match:continue
   if i in {868173695,1026167578,1454521320,258282034,1899809898,1820840010,1180683301,580307068,696491622,302976010,110988810,18751034,1794447528,1939583275,376773260}:continue
   if re.search(r'\b(?:supernatural|witchcraft|witch doctor|vampires?|werewol\w+|fairies|fairy|occult|romantasy|shifters?|monster\w*|mythic|fan kit|demon\w*|rewards include)\b',txt,re.I):
    held.add(i)
    continue
   support={
    'publishing/art books':r'\b(?:book|notebook|arts magazine|volume|pages|print run|collect\w*|portfolio|exhibition catalog|hardcover|paperback|catalogue|limited edition prints|printed|publication|monograph|workbook)\b',
    'art/sculpture':r'\b(?:sculptur\w+|bronze|hand carved|fiber art|stone carving|ceramic\w*|clay|plaster|gallery|garden sculpture|wall installation)\b',
    'journalism/audio':r'\b(?:interview\w*|news|report\w*|politic\w*|radio|local history|social issues|sports?|films?|music|educational|social justice|community|culture|comedy)\b',
    'technology/sound':r'\b(?:equipment|music|amplifi\w+|stereo|bluetooth|wireless|electronic|sound system|speakers?|microphones?|headphones?|analog|input|channel|passive|recording gear)\b',
    'publishing/radio & podcasts':r'\b(?:food|music|culture|news|politic\w*|first season|personal stories|studio|entertainment|business|comedy|local|sports?|interview\w*|educat\w*|health)\b',
    'art/public art':r'\b(?:neighborhood|aesthetic|wall|paint|glass|clay|bricks?|public\s+space|sculpture|local|permanent|community|outdoors?)\b',
    'art/installations':r'\b(?:gallery|visitors|exhibition|museum|ceramic|canvas|clay|sound|light|bronze|wood|wall)\b',
    'art/painting':r'\b(?:artist|oil|watercolo\w+|palette|canvas|acrylic|gallery|brushes|paints|pigments?|exhibition|sketchbook|prints?)\b',
    'publishing/periodicals':r'\b(?:interview\w*|journalism|literary|articles|artists?|politic\w*|music|news|reporters?|fashion|local|fiction|health|travel|history|educational)\b',
   }
   cue=re.search(support[c],p,re.I) if c in support else None
   if c in support and not cue:continue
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
  (root/'pass26-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass26-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass26-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
