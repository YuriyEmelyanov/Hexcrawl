import sqlite3,json,re,gzip
from collections import Counter,defaultdict
from pathlib import Path
from importlib.machinery import SourceFileLoader
w=Path(__file__).parent
native=SourceFileLoader('offers',str(w/'171944_native_offers.py')).load_module()
def unzip(paths):
 for p in paths:
  j=json.load(gzip.open(p,'rt'))
  yield from j if isinstance(j,list) else j['rows']
known=set(json.loads((w/'accepted-before-171944-october.json').read_text()))
known.update(json.loads((w/'remaining-run1518-final-overlay.json').read_text()))
known.update(r['native_id'] for r in json.loads((w/'queue-1518-finaldraft.json').read_text()))
for p in w.glob('kickstarter-*-0[1-9].json'):
 try: known.update(r['native_id'] for r in json.loads(p.read_text()).get('rows',[]) if r.get('platform')=='Kickstarter')
 except AttributeError: pass
known.update([627554683,671253553])
eligible={int(r[0]) for r in unzip([*w.glob('bitmorse-native-*-pending-*.json.gz'),*w.glob('kickstarter-october-native-pending-*.json.gz'),*(w/'february-final-queue').glob('*.json.gz'),w/'dec2026-snapshot'/'after-open.json.gz',*(w/'dec2026-snapshot').glob('older-open-*.json.gz')])}-known
families=[
('food_service',r'\b(?:food truck|brewery|coffee shop|tea shop|bakery|vegan restaurant|bookshop café|coffee roaster|pizzeria|ice cream (?:shop|parlor)|coffee roasting|espresso bar|brewing company)\b',r'\b(?:open(?:ing)?|build(?:ing)?|renovat\w+|equipment|serv(?:e|ing)|launch(?:ing)?|location|kitchen|truck|espresso|permit|restaurant|roast(?:ed|ing)?)\b'),
('fashion_production',r'\b(?:t[- ]shirts?|leggings|leather bags?|sneakers?|fashion collection|denim jeans|dress shirts?|swimwear|waterproof jackets?|socks|underwear|lingerie|jewelry|earrings|purses?|handbags?)\b',r'\b(?:organic cotton|recycled fabric|sizes|sewn|handmade|handcrafted|made in|screen[- ]print|ethical(?:ly)?|cut and sew|wear|engraved|production|apparel|garments?|collection|textile|print(?:ed|ing)?)\b'),
('ordinary_goods',r'\b(?:wallets?|phone cases?|phone stands?|flashlight|bike lights?|pocket knife|cutting board|beard oil|handcrafted soap|tool belt|hiking boots|bicycle rack|garden planter|stainless steel bottles?|fountain pens?|yoga mats?)\b',r'\b(?:leather|stainless|manufactur\w+|handmade|handcrafted|machined|waterproof|material|outdoor|cycling|bicycle|durable|compact|batch|protection|charging|crafted|personalize|color|organic|sustainable)\b'),
('recorded_edition',r'\b(?:CD|vinyl|EP|studio album|full[- ]length album|recording|first album|new album|album)\b',r'\b(?:mix(?:ing|ed)|master(?:ing|ed)|press(?:ing|ed)|track(?:s| list)|song(?:s|writing)|merch|record label|recording studio|musicians|orchestra|download|recorded in|album release|vocals?|session players)\b'),
('film_production',r'\b(?:short[- ]film|documentary|feature film|independent film|film production|student film|video documentary|cinema)\b',r'\b(?:film festival|shoot(?:ing)?|film crew|camera|film about|directed by|screening|cinematograph\w+|post[- ]production|cast and crew|studio production|actors?|sound design|film school|filmmaker|interviews?|production team)\b'),
('physical_art',r'\b(?:art exhibition|photo exhibition|art show|art gallery|photographic prints?|photography exhibition|sculpture|ceramics|pottery|letterpress|fine art prints?|screen print|art installation)\b',r'\b(?:gallery|artwork|edition|showing|display|ceramic|printing|print run|commission|artwork|public exhibition|photography|installation|materials?|in a museum|sculptor)\b'),
('existing_group_event',r'\b(?:dance company|marching band|theatre company|theater company|school orchestra|community garden|farmers market|animal shelter|cycling team|youth orchestra|dance festival|choir|short film festival|local theatre|local theater)\b',r'\b(?:rehearsal|stage|performing|performance|concert|opening|construction|garden beds|equipment|fencing|produce|theatre tickets|tour|charitable|outreach|travel|rescue|volunteers|growing)\b')]
families=[(x,re.compile(y,re.I),re.compile(z,re.I)) for x,y,z in families]
hold=re.compile(r'\b(?:rpg|game(?:s|play|r)?|role.play\w*|dungeon\w*|dragons?|wargam\w*|gaming|hexcrawl|hexagons?|miniatures?|dice|gaming|gamers?|bonus tiers?|adventure maps?|scenario packs?|battle maps?|playable|worldbuilding|zines? and games?|cards?|collectible mechanics)\b',re.I)
by_id=defaultdict(list)
for db in ('1621-creator-cache.sqlite','171944-bitmorse-source.sqlite'):
 using=sqlite3.connect(w/db)
 for k,title,dt,category,outcome,route,pitch,source,line,archive_member,identity_source,group_name in using.execute('select * from archives'):
  if k not in eligible or not(dt and title and pitch and route and source and line) or '2010-01-01'>dt or dt>='2026-12-04':continue
  by_id[k].append((title,dt,category,outcome,route,pitch,source,line,archive_member,identity_source,group_name))
rows=[];pend=[]
for k,corpus in by_id.items():
 if len({(x[1][:10],x[4].split('?')[0].rstrip('/')) for x in corpus})>1:
  pend.append((k,'conflicting_native_date_or_route'));continue
 if any(hold.search(t+' '+p) or native.HOLD.search(t+' '+p) for t,_,_,_,_,p,*_ in corpus):
  continue
 for title,dt,cat,out,route,pitch,source,line,member,identity,group in sorted(corpus,key=lambda x:-len(x[5])):
  for fam,a,b in families:
   first=a.search(title+' '+pitch); second=b.search(pitch)
   if not(first and second) or first.group(0).casefold()==second.group(0).casefold():continue
   rows.append(dict(platform='Kickstarter',native_id=k,title=title,launch_utc=dt,launch_year=int(dt[:4]),canonical_url=route,category=cat,status='E:kickstarter_concrete_offer_'+fam,basis='Original creator identifies a concrete '+fam.replace('_',' ')+' and states its funded production, delivery, venue or operating use.',source_url=source,source_locator={'file_or_archive_member':member,'physical_line':line,'source_group':group,'identity_source':identity},evidence_terms=[first.group(0),second.group(0)],pitch=pitch))
   break
  else:continue
  break
rows.sort(key=lambda r:(r['launch_year'],r['native_id']))
(w/'1917-ks-replay-results.json').write_text(json.dumps({'rows':rows,'pending':pend,'eligible_native_ids':len(eligible),'native_text_available':len(by_id)},ensure_ascii=False))
print(len(eligible),len(by_id),len(rows),Counter(r['status'] for r in rows),Counter(r['launch_year'] for r in rows))
import random
for r in random.Random(471).sample(rows,min(50,len(rows))):print(r['native_id'],r['status'],r['title'],'|',r['pitch'][:150])
