"""Select compatible pairs of creator statements about specific non-RPG projects."""
from pass13 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen
from collections import defaultdict, Counter
import json,re,sqlite3
from hashlib import sha256
for n in ('thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth'):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
spec={'film & video/documentary': ('documentary subject or filming action', 'document(?:s|ing)|filmmaker|film|camera|footage|interview\\w*|real life|true story|behind the scenes|follows (?:the|two|three|four)|actual events|look into|profiles the|snapshot of|explores the life|film festival|cinematic'), 'film & video/shorts': ('short film format or scene production', 'short film|a short|movie|film|filmmaker|on film|screenplay|picture|actors?|filming|shooting|fictional story|tells the story|one day.*finds|cinema|premiere|crew|narrative short'), 'film & video/webseries': ('series format or program episode', 'episode|episodic|film|cast|comedy series|entertainment show|web show|on youtube|documentary|series about|video series|stories about|story of|camera|youtube series|season of'), 'film & video/animation': ('animation technique or playback format', 'animation|animated|cartoon|short film|animate|animator|voiceover|voice over|voice actors|stop motion|frame by frame|visual story|children.s show|make a pilot'), 'film & video/comedy': ('fixed comedy production', 'written and directed|a comedy|sketch|skits?|film|short|sitcom|stand[ -]up|acting|comedian|pilot|satire|parody|comedy that|web series|actors?|live show'), 'film & video/drama': ('fixed dramatic production', 'drama|film|trailer|actors?|director|preproduction|cinemato\\w+|filming|cast|screenplay|story of|shoot a|pre production|on screen'), 'film & video/music videos': ('specific song with video or performance', 'music video|video|recording|song|a single|new track|artist|artist.s|musicians?|band|videographer|vocalist|story told'), 'film & video/narrative film': ('fixed narrative with camera or filmmaking', 'filming|short|cinema|screen|film|production|actors?|tells the story|true story|script|cast'), 'film & video/television': ('television production format', 'episode|television|tv show|documentary|tv series|camera|broadcast|news program|tune in|producing a show'), 'publishing/nonfiction': ('nonfiction content or production', 'book|cookbook|memoir|autobiography|printed|publication|buy a copy|non fiction|paperback|by the author|a guide to|illustrated history|writing project|true stories|nonfiction|hardback|life story|publish.*work'), "publishing/children's books": ('printed children reading form', 'picture book|children.s book|bedtime|a rhyming|illustrated|rhyming story|written for|reading to|bedtime stories|a book|this book|short stories for|stories about|teach children|illustrations|print a copy|adventures of'), 'publishing/fiction': ('author describes fixed written narrative', 'writing a|about a young|character named|a book|my book|a novel|suspense novel|fiction novel|novella|this story|thriller|young adult novel|story about (?:life|love)|kindle book|finished writing|publishing costs|print books|fiction story|serial fiction|paperback|romance'), 'publishing/poetry': ('poem formatting and readership', 'poems?|poetry|read your|poetry reading|spoken word|printed|manuscript|book of|publishing|anthology|oral poetry'), 'comics/comic books': ('fixed drawn narrative', 'comic strips?|comic series|comic book|readers|comic about|illustrated tale|panel comic|artist draws|book series|writing a comic|in print|printed copies|pages of comics|drawn pages'), 'comics/graphic novels': ('published sequential narrative', 'graphic novel|graphic memoir|a comic|comics|illustrations|pages|print run|sequential art|author.s work|drawn art'), 'photography/photobooks': ('photographic reproduction purpose', 'photo book|photographic book|photography|prints?|photographs?|full.color|black and white|camera|images in|a book on'), 'fashion/footwear': ('sole footwear manufacturing', 'shoes?|boot|boots|footwear|shoe designs?|insoles?|soles?|sneakers?|slippers?|sandals?|heels|sock|socks'), 'fashion/jewelry': ('specific metal adornment', 'earrings|rings|necklace|jewelry|jewellery|bracelets|sterling|beads|carats?|plating|silver|gold|pendant'), 'food/food trucks': ('vehicle food service', 'food truck|mobile cafe|mobile kitchen|food cart|kitchen|truck|catering|mobile food|street food|chef|restaurants?|serving food'), 'food/restaurants': ('food service and kitchen', 'restaurant|cafe|bistro|chef|food|kitchen|local produce|serving our|fresh meals|cooking|dining|ordering|menu|winery|takeout'), 'food/drinks': ('prepared beverage and ingredients', 'drinks?|beverages?|brewing|coffee|juice|alcohol|liquor|mead|beer|wine|soda|tea|distilling|cocktail|seltzer|water'), 'food/small batch': ('small-scale food production', 'chocolate|cookies|baking|cheese|cook|recipes|sweet|hot sauce|sauce|sour dough|flavors|vegan|kitchen|batches|spice|candy|food'), 'food/farms': ('agricultural cultivation', 'gardening|seeds|farms?|crops?|planting|harvest|vegetables|farming|vineyard|greenhouse|farming tools|irrigation|food')}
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
    'publishing/nonfiction':r'\b(?:cookbook|memoir|autobiography|nonfiction|non.fiction|printed|print run|paperback|hardcover|hardback|firsthand|chapters|pages|through photos|publishing|illustrations|happened to me|career|documenting|business guide|life story|true stories|childhood|personal experienc\w*|personal stories|personal journey|real life|medical|disease|depression|parenthood|families|my family|recipe\w*|exercises|mental health|self.awareness|education\w*|how to book)\b',
    'publishing/fiction':r'\b(?:novels?|novellas?|paperback|hardcover|audiobook|ebook|print\w*|literary|fiction|publish\w*|written|writing|pages)\b',
    'comics/graphic novels':r'\b(?:graphic novels?|comic\w*|graphic memoir|sequential|drawn|illustrat\w*|inks? and colou?rs?)\b',
    'comics/comic books':r'\b(?:graphic novels?|comic\w*|graphic memoir|sequential|drawn|illustrat\w*|inks? and colou?rs?)\b',
    'film & video/drama':r'\b(?:film|shooting|drama|screenplay|director|cast|camera|actors|moving picture)\b',
    'film & video/narrative film':r'\b(?:film|short|cinema|filming|production|actors?|documentary)\b',
    'film & video/webseries':r'\b(?:web series|video series|production|filming|episode|youtube|season|camera|films?|casting|screen)\b',
    'film & video/music videos':r'\b(?:song|music|track|record|band|musician|studio|artist|danc\w*)\b',
    'food/restaurants':r'\b(?:restaurant|cafe|chef|dining|kitchen|fresh meals|cooking|menu|serving|takeout|locally sourced|dishes)\b',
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
  (root/'pass25-alias.json').write_text(json.dumps({q:sorted(ids) for q,ids in sigs.items() if len(ids)>1},ensure_ascii=False,indent=2))
  outputs,audit=defaultdict(list),defaultdict(list)
  for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
   if i not in matches or i in held or i in alias or protected:continue
   ar,ix,day,t,p,c,tag,proof=matches[i][0]
   part='early' if date[:4]<='2018' else 'later'
   outputs[part].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
   audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
 for key,rows in outputs.items():
  (root/('pass25-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
 (root/'pass25-audit.json').write_text(json.dumps({tag:sorted(rows)[:50] for tag,rows in audit.items()},ensure_ascii=False))
 print({k:len(v) for k,v in outputs.items()},{k:len(v) for k,v in audit.items()},len(alias&matches.keys()))
if __name__=='__main__':main()
