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
known.update([627554683,671253553,1920325207,1369695886])
known.update(r['native_id'] for r in json.loads((w/'1917-ks-audited.json').read_text())['rows'])
eligible={int(r[0]) for r in unzip([*w.glob('bitmorse-native-*-pending-*.json.gz'),*w.glob('kickstarter-october-native-pending-*.json.gz'),*(w/'february-final-queue').glob('*.json.gz'),w/'dec2026-snapshot'/'after-open.json.gz',*(w/'dec2026-snapshot').glob('older-open-*.json.gz')])}-known
known.update(json.loads((w/'1917-ks-current-native-ids.json').read_text()))
eligible.difference_update(known)
families=[
 ("period_recording",r"\b(?:7[- ]inch|12[- ]inch|45 rpm|record release|compact disc|mix tape|mixtape|LP|pressing)\b",r"\b(?:album|vinyl|record label|songs?|audio tracks?|studio recordings?|musical|instrumental|music album|guitarist|soundtrack|musicians?|rhythm|orchestra)\b"),
 ("documented_physical_venue",r"\b(?:dog park|tennis court|recording booth|baking oven|animal sanctuary|ice rink|school playground|cat cafe|food pantry|food bank|boxing ring|maker space|makerspace|record store|new studio|clay studio|craft market|sewing studio|barber shop|butcher shop|pastry shop|paint studio|record store|coffeehouse|public park|community pool|skate park|animal hospital)\b",r"\b(?:funding|refurbish\w*|build\w*|lease|rent|open\w*|relocat\w*|roof|walls?|floor|furnish\w*|pay for|instal\w*|repair\w*|expand\w*|renovat\w*|furniture|equipment|local residents?|visitors)\b"),
 ("physical_food_and_recipe",r"\b(?:pizza|sauce|marmalade|honey|olive oil|vinegar|roast beef|cheesecake|gelato|beer|cookies|bagels|bread|coffee|vegan dishes|catering|tacos)\b",r"\b(?:our recipe|recipes from|bak(?:ing|ery)|small batch|ingredients|restaurant|consume|lunch|brewed|beans roasted|made in our kitchen|drive[- ]thru|our oven|bottled|locally sourced|homemade|home[- ]made)\b"),
 ("nonfiction_signed_edition",r"\b(?:monograph|print anthology|cookbook|guidebook|photo essay|manual|catalogue|catalog)\b",r"\b(?:sewing patterns?|sourdough|family recipes|historic architecture|wedding photography|birdwatching|true crime|landscape photography|minimalist living|vegetable gardens?|trail running|knitting|children learning to read|textile heritage|urban planning|historical studies|memoir|poetry|bicycle repair|motorcycle repair|coffee brewing)\b"),
 ("verifiable_nongame_research",r"\b(?:field research|research project|doctoral research|PhD research|scientific study|field expedition|volunteer project|community project)\b",r"\b(?:researching wild|measuring water|analyzing soil|sampling seawater|monitoring wildlife|laboratory equipment|counting birds|coral restoration|coral reefs|botanical specimens|recording bird|turtle nesting|local families|soil samples|vegetation surveys|genetic analysis|native plants)\b"),
 ("physical_housing_repair",r"\b(?:tiny house|mobile home|home renovat\w*|public housing|emergency shelter|communal housing|school roof|schoolhouse|classroom renovation|classroom|farmhouse|historic barn|roof repair|restoration of)\b",r"\b(?:families|tenants?|residents?|renovation costs?|new windows|new roof|foundation work|home insulat\w*|solar power|replace the roof|install roof|paint the walls|children can learn|teachers and students|educators|students|music lessons|toilet facilities)\b"),
 ("non_game_recreational_hardware",r"\b(?:carbiner|carabiner|mountain bikes?|running shoes?|raincoat|camping tent|camping stove|tool kit|repair kit|climbing shoes?|skateboards?|camping hammock|bicycle saddle|wakeboard|surfboards?|kayaks?|road bikes?|camping chair|wetsuits?|drybags?|dry bags?)\b",r"\b(?:wear|trail|hiking|waterproof|outdoor|carbon fiber|pulley|lightweight|stainless steel|ripstop|nylon|cotton|materials?|designed to|suspension|buoyancy|ride|cyclists?|safety harness|running|bicycle)\b"),
 ("literal_education_or_community_event",r"\b(?:science fair|math tutoring|preschool|summer school|back to school|school supplies|classroom supplies|reading program|dance scholarship|literacy program|after[- ]school program|school trip|school tour|chemistry lab|music lessons|book drive|school robotics team|school band)\b",r"\b(?:playgrounds?|students?|schoolchildren|pupils|study|teachers?|educators?|reading|school equipment|curriculum|lessons|school books|pens and pencils|school uniforms|classroom|to attend|school fees|tuition|school transportation)\b"),
 ("explicit_nonfiction_doc_subject",r"\b(?:film|video|documentary|series|podcast|project)\b",r"\b(?:interviews? with Holocaust survivors|music industry interviews|oral histories of|stories of cancer survivors|scientific expedition to|climate change documentary|educational documentary|follows a teacher|document the lives of|interviews? with local residents|lost his job|woman who survived|voices from prison|life of a musician|local history documentary)\b"),
 ("fixed_visual_gallery_edition",r"\b(?:posters?|calendars?|giclée|photographic works?|photo project|art collection|embroider\w*|knitwear|enamel pins?|clay sculptures?|hand thrown ceramics)\b",r"\b(?:foil stamping|silk screen|giclée print|archival paper|gallery exhibition|portrait photography|pin presentation|enamel coating|glazed|ceramic kiln|stitch(?:ing|ed)|made from cotton|textile fiber|organic cotton|earthenware|pin backs|embroidery thread|recycled yarn)\b")
]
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
(w/'1917-ks-new-material-results.json').write_text(json.dumps({'rows':rows,'pending':pend,'eligible_native_ids':len(eligible),'native_text_available':len(by_id)},ensure_ascii=False))
print(len(eligible),len(by_id),len(rows),Counter(r['status'] for r in rows),Counter(r['launch_year'] for r in rows))
import random
for r in random.Random(471).sample(rows,min(50,len(rows))):print(r['native_id'],r['status'],r['title'],'|',r['pitch'][:150])
