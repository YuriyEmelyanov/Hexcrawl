"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth',):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
spec={
 'fixed film and story or production':(
  r'\b(?:film|movie|documentary|sitcom|webseries|screenplay|animation|filmmaker|short film|cinema|feature length|cinematography|web series)\b',
  r'\b(?:plot|director|cast|camera|sound design|editing|post production|filming|shooting|actors?|producer|screening|screened|film festival|cinematograph\w+|locations and crew|budget for filming|special effects|scene|footage|run time|tells the (?:real |true )?story|follows (?:the |a |an )|based on a true story|true events|makeup and costumes|pitch trailer|story of (?:a|an|the))\b'),
 'printed reading work and production or reader':(
  r'\b(?:novels?|memoirs?|cookbooks?|picture book|children.s book|photo book|photobook|book of|book series|coffee table book|comic books?|comic series|comic strip|graphic memoir|poetry book|short stories)\b',
  r'\b(?:pages|copies|publish\w+|print run|printing costs|illustrat\w+|readers?|read aloud|bilingual edition|paperback|hardcover|bookstores?|bookshops?|self publish\w*|launch of the book|ebook|graphic novel|recipes?|poems?|writing|tells the (?:real |true )?story|based on a true story|follows (?:the |a |an )|fiction|in print)\b'),
 'consumer fashion and material or fit':(
  r'\b(?:trousers?|swimwear|swimsuits?|bikinis?|leggings|jackets?|shirts?|hoodies?|jackets?|raincoats?|garments?|sweaters?|socks|underwear|shorts|shoes|boots|footwear|handbags?|wallets?|sunglasses|eyeglasses|jewelry|jewellery|earrings|necklaces?|bracelets?|sneakers?|sandals?|bow ties?)\b',
  r'\b(?:fabric|cotton|textiles?|wool|leather|sizing|fit|insole|soles?|hand ?made|hand ?crafted|hand ?sewn|hand ?dyed|woven|recycled|printed|embroidery|embroidered|waterproof|weatherproof|stainless steel|silver|gold|copper|gemstones?|beads?|stitched|stitching|denim|made in italy|designed for|dress up|clothing|fashion|optic\w*|uv protection|shoe laces)\b'),
 'audio publication and fixed production':(
  r'\b(?:album|songs|recording|band|musicians?|music video|choir|ep|mixtape|singer songwriter|concert|recital|orchestra)\b',
  r'\b(?:guitar|acoustic|songwriting|symphony|choir|recording studio|studio|record label|remix|vinyl|tracks?|rehearsal|sound engineer|sound recording|mixing|mastering|guitarist|vocalist|vocals|live music|original songs|composer|gig|shows|concert|instruments|drums|engineered|on stage|singer|music video|cover songs)\b'),
 'food production or provisions':(
  r'\b(?:food truck|restaurant|caf[ée]|bakery|winery|brewery|coffee|cider|tea|chocolate|sauce|pizza|bread|beer|cheese|wines?|pasta|cakes?|cookies|food cart|kitchen|recipe|honey|desserts?|herbs|spices)\b',
  r'\b(?:ingredients|cooking|serve|menu|kitchen|chef|bake|baking|batches|ferment\w+|brewing|roasting|tasting|catering|bottles|bottling|tasty|delicious|organic|home made|vegan|vegetarian|gluten free|raw milk|drinks|meals|handcrafted|eat|eating|made with|local produce)\b'),
 'physical household or office object':(
  r'\b(?:lamp|lamps|lampshades?|furniture|chairs?|coffee table|standing desk|mugs?|shelves|bench|cutting board|blankets?|mattress|sleeping bags?|towels?|wallets?|pens?|fountain pen|notebooks?|storage bins?|water bottles?|kettle|toaster|ovens?|vacuum cleaners?|cushions?|dishes|bowls|planters?|garden tools?|gardening tools?|kitchen cabinets?|planter)\b',
  r'\b(?:bedroom|bathroom|kitchen|dining|furniture|apartments?|tabletop surface|stainless steel|foldable|folding|lumens|lightbulb|lighting|socket|usb charging|ergonomic|washable|organic cotton|recycled|leather|engraved|glazed|ceramic|titanium|wooden|cushion|hand ?crafted|upholstery|handles|heating|insulation|lids|made of|made from)\b'),
 'fixed art presentation with physical medium':(
  r'\b(?:art exhibitions?|art show|public art|gallery|gallerist|paintings?|sculptures?|mural|screen prints?|photographs?|photographic|art installations?)\b',
  r'\b(?:museum|canvas|pigments?|watercolou?rs?|acrylic|gallery|overpaint|display|frames?|photographs|photo paper|print run|framed|on canvas|film photography|laser cut|exhibit\w*|kiln|acrylic paint|gallery opening|portrait photography|gallery space|large scale outdoor|silver gelatin|analog photography)\b'),
}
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
  (root/'pass14-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass14-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass14-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
