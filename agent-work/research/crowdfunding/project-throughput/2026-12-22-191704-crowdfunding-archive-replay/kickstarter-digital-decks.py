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
families = [
 ("traditional_52_playing_cards",r"\b(?:standard (?:deck|poker)|52[- ]card|deck of (?:52|poker)|52[- ]playing cards|traditional playing cards|full deck of cards)\b",r"\b(?:suits?|spades|clubs|hearts|diamonds|jokers?|pips?|court cards?|aces?|poker|blackjack|playing cards)\b"),
 ("traditional_deck_fabrication",r"\b(?:poker|blackjack|bridge|rummy|standard playing cards|cardistry|flourish|USPCC|United States Playing Card Company)\b",r"\b(?:court cards?|red backs?|blue backs?|pips?|aces?|suits?|52 cards|playing cards for magicians|sleight of hand|smooth handling|sleights|flourishes|cardistry|card magic|deck of cards)\b"),
 ("digital_platformer",r"\b(?:platformer|platform game|puzzle platformer|side.scrolling game|side.scroller|precision platformer|action platformer|metroidvania)\b",r"\b(?:playstation|nintendo switch|steam|PC|Xbox|Game Boy|pixel|pixels|power.up|joystick|controller|responsive controls|levels|mobile|console|demo|sprites|jumping|jump and|side.scrolling|retro videogame|video game)\b"),
 ("digital_fixed_story",r"\b(?:visual novel|kinetic novel|interactive fiction software|adventure video game|point.and.click (?:adventure|game))\b",r"\b(?:playstation|nintendo switch|Steam|PC|Xbox|download for|Windows|Android|iOS|Ren.Py|characters? sprites?|art assets|graphics|save slots|fully voiced|dialogue choices|voice actors|point.and.click|video game|screen|on Steam|digital download)\b"),
 ("digital_action_title",r"\b(?:video game|videogame|computer game|mobile game|arcade game|stealth game|first.person shooter|twin.stick shooter|racing game|flight sim(?:ulator)?|bullet hell|pixel art game|action game|strategy video game)\b",r"\b(?:Steam|Nintendo|Xbox|Mac and PC|Android|iOS|PlayStation|Windows|Unity(?:3D)?|Unreal Engine|sprites|Game Maker Studio|frame.?rate|console|early access|esports|server latency|video.?game controller|mobile download)\b"),
 ("add_on_for_digital",r"\b(?:video game|console|arcade|Steam Deck|Nintendo Switch|Game Boy|PlayStation|Xbox|Wii|SteamVR)\b",r"\b(?:cartridge cases?|thumbstick|analogue sticks?|controller grips?|controller stand|arcade controls|joystick|replacement screen|docking station|protective case|battery pack|adapters?|charging stand|buttons?|arcade cabinet|screen protector)\b"),
 ("fixed_music_performances",r"\b(?:video game soundtrack|videogame soundtrack|game music|game soundtrack)\b",r"\b(?:orchestra|LP|vinyl pressing|soundtrack on vinyl|songs?|remaster|audio release|piano arrangements|music covers|recorded music|recorded performance|music performances?|orchestral arrangements?|limited edition CDs)\b")
]
families=[(x,re.compile(y,re.I),re.compile(z,re.I)) for x,y,z in families]
hold=re.compile(r"\b(?:TTRPG|table.?top (?:RPG|roleplay|role.playing)|RPG (?:setting|adventure|supplement|campaign)|D\s*&\s*D|DnD|Dungeons & Dragons|Dungeon Master|Shadowdark|DCC RPG|Pathfinder RPG|hex[- ]?crawls?|hexagons?|hexes|hex[- ]?grid|world.?building|map editor|map creator|map generator|world maker|map creation|sandbox (?:map|maker)|physical (?:rulebook|board|adventure module)|adventure module|companion game|adventure supplement|board[- ]games?|miniatures?|dice|battle maps?|stretch[- ]goals?|bonus (?:game|adventure|standalone|tiers?)|card[- ]based RPG|solo tabletop|physical game)\b",re.I)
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
 if any(hold.search(t+' '+p) for t,_,_,_,_,p,*_ in corpus):
  continue
 for title,dt,cat,out,route,pitch,source,line,member,identity,group in sorted(corpus,key=lambda x:-len(x[5])):
  for fam,a,b in families:
   first=a.search(title+' '+pitch); second=b.search(pitch)
   if not(first and second) or first.group(0).casefold()==second.group(0).casefold():continue
   rows.append(dict(platform='Kickstarter',native_id=k,title=title,launch_utc=dt,launch_year=int(dt[:4]),canonical_url=route,category=cat,status='E:kickstarter_concrete_offer_'+fam,basis='The original publisher discloses a specific fixed format and supplies a second independently interpretable detail about the funded use.',source_url=source,source_locator={'file_or_archive_member':member,'physical_line':line,'source_group':group,'identity_source':identity},evidence_terms=[first.group(0),second.group(0)],pitch=pitch))
   break
  else:continue
  break
rows.sort(key=lambda r:(r['launch_year'],r['native_id']))
(w/'1917-ks-specific-digital-deck-results.json').write_text(json.dumps({'rows':rows,'pending':pend,'eligible_native_ids':len(eligible),'native_text_available':len(by_id)},ensure_ascii=False))
print(len(eligible),len(by_id),len(rows),Counter(r['status'] for r in rows),Counter(r['launch_year'] for r in rows))
import random
for r in random.Random(471).sample(rows,min(50,len(rows))):print(r['native_id'],r['status'],r['title'],'|',r['pitch'][:150])
