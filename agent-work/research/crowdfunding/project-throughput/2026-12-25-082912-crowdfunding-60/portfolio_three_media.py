"""Fresh media batches with explicit distribution, formats and cross-sighting protection."""
import json,re,sqlite3
from collections import defaultdict, Counter
from hashlib import sha256
from review_stock import root
from stocked_portfolio import prior_ids

not_digital=re.compile(r'(?i)\b(?:ttrpg|tabletop|table.top|pen\s+and\s+paper|5e|d\s*&\s*d|dnd|d20|roll20|foundry\s+vtt|virtual\s+tabletop|board\s+game|card\s+game|game\s+master|gm\s+screen|regional\s+map|hex\s*map|hexcrawl|map\s+editor|map\s+generator|campaign\s+setting|map\s+tool|zine\s*quest|rulesets?|playable\s+rules|regional\s+travel\s+rules|print.and.play|printable\s+rules|rulebook|physical\s+version|cross.media|mixed.reality)\b')
strong_digital=re.compile(r'(?i)\b(?:windows|osx|linux|steam|xbox|playstation|nintendo\s+switch|ios|android|itch\.io|epic\s+games\s+store|gog)\b')
playable_distribution=re.compile(r'(?i)\b(?:(?:alpha|beta|game|downloadable|latest)\s+builds?|public\s+demo|beta\s+demo|demo\s+build|steam\s+keys?|downloadable\s+demo|download\s+(?:the|our)\s+(?:game|demo)|download\s+(?:on|from)|early\s+access|wishlist|game\s+engine|play\s+(?:a\s+demo|our\s+demo)|digital\s+release|mac\s+and\s+pc|port\s+(?:for|to)|launching\s+on|debut\s+on|demo\s+on)\b')
computergame=re.compile(r'(?i)\b(?:video\s*game|computer\s+game|indie\s+game|pc\s+game|mobile\s+game|video\s+gaming|gaming\s+console|rpg\s+maker|unity\s+game|unreal\s+engine|stealth\s+game)\b')
tarot=re.compile(r'(?i)\b(?:tarot\s+deck|tarot\s+cards?|deck\s+of\s+tarot)\b')
standard_divination=re.compile(r'(?i)\b(?:rider.waite|major\s+arcana|minor\s+arcana|traditional\s+tarot|tarot\s+readings?|78\s*[- ]?cards?|divination\s+deck|divination\s+practice|tarot\s+readers?)\b')
comic=re.compile(r'(?i)\b(?:a\s+\d+\s*(?:-|\s)page\s+comic|\d+\s*(?:-|\s)page\s+graphic\s+novel|issue\s+#?\d+\s+of\s+(?:my|our|the)\s+(?:new\s+)?(?:comic|manga)|manga\s+volume\s+\d+|chapter\s+\d+\s+of\s+my\s+manga|illustrated\s+comic\s+strip|graphic\s+memoir|autobiographical\s+graphic\s+novel|serialized\s+comic\s+book|serialised\s+comic\s+book|comic\s+anthology|collected\s+comic\s+strips?)\b')
protected=prior_ids()
for name in ('creator-purpose-early','creator-purpose-later','explicit-form-early','explicit-form-later','snapshot-novel-verdicts','independent-profile-early','independent-profile-later'):
    path=root/(name+'.ndjson')
    if path.exists():
        for l in path.open():
            r=json.loads(l)
            protected.add(r[0] if isinstance(r,list) else r['native_id'])
with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    hold=set()
    decisions={}
    for i,ar,ix,day,t,b,c in db.execute('select * from witness'):
        if i in protected:continue
        txt=' '.join((t+' '+b).split())
        if not_digital.search(txt):
            hold.add(i)
            continue
        if i in decisions or len(re.findall(r"[^\W\d_]+",b))<5:continue
        if c.split('/')[0] in ('art','design','crafts','publishing','games') and (x:=tarot.search(txt)) and (y:=standard_divination.search(txt)):
            decisions[i]=(ar,ix,day,t,c,'traditional_divination_cards',x.group()+' / '+y.group(),b)
        elif c.startswith(('comics','publishing')) and (x:=comic.search(txt)):
            decisions[i]=(ar,ix,day,t,c,'specified_serial_or_illustrated_narrative',x.group(),b)
        elif c in ('games/video games','games/video-games','games/mobile games') and (x:=strong_digital.search(txt)) and (y:=playable_distribution.search(txt) or computergame.search(txt)):
            decisions[i]=(ar,ix,day,t,c,'video_game_distribution',x.group()+' / '+y.group(),b)
    batches=defaultdict(list)
    audit=defaultdict(list)
    for i,date,u,src,idx,flag in db.execute('select * from project order by utc,id'):
        if i in hold or i not in decisions:continue
        ar,ix,day,t,c,rule,proof,b=decisions[i]
        # An RPG keyword alone is expected in a named video game. Retain all
        # previously protected non-video rows for independent human review.
        if flag and rule!='video_game_distribution':
            continue
        batch='three-media-'+('early' if date[:4]<='2018' else 'later')
        batches[batch].append([i,date,ar,ix,u,day,t,c,rule,proof,src,idx])
        audit[rule].append([sha256(str(i).encode()).hexdigest()[:10],i,t,proof,b])
for name,rows in batches.items():
    (root/(name+'.ndjson')).write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in rows))
(root/'three-media-sample.json').write_text(json.dumps({tag:sorted(rows)[:16] for tag,rows in audit.items()},ensure_ascii=False,indent=2))
print({name:len(rows) for name,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()})
