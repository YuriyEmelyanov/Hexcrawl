"""Campaign dispositions from explicit products and production statements."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
import re
import sqlite3

from pass4 import guard, HOLD, BOOK_HOLD, MIX, root

for line in (root/'readback-fourth/refs.tsv').read_text().splitlines():
    ix, _, _, platform = line.split('\t')
    if platform == 'Kickstarter':
        for row in map(json.loads,(root/'readback-fourth'/f'{ix}.ndjson').open()):
            guard.add(row[0] if isinstance(row,list) else row['native_id'])

# Apply to every category before disposition. A contrary archived witness holds the ID.
extra = re.compile(r'(?i)\b(?:gaming|games?|fantasy|lore|dungeon|geeks?|cartograph\w*|maps?|avatar|mythos|worldbuilding|role\s*play\w*|for\s+play|castles?|quest|adventure\s+game|campaign\s+setting|interactive\s+(?:fiction|story)|terrain|cosplay|fan\s+film|fanfiction|anthology\s+of\s+worlds)\b|桌遊|桌游|六角格|テーブルトーク')

rules = {
    'music recording or performance': ('music,film & video,film-video',
        r'\b(?:our|my|the band.s)\s+(?:(?:first|second|third|fourth|full.length|new|latest|next|upcoming|debut|independent|original|studio|brand.new|solo|live|gospel|christmas|music|acoustic)\s+){0,5}(?:album|ep|music\s+video|mixtape)\b|\b(?:releas\w+|record\w+|master\w+|mixing|pressing)\s+(?:(?:of|and|mastering|our|my|an?|the|this|first|new|original|upcoming|debut|studio|full.length|brand.new|vinyl|record|acoustic)\s+){0,7}(?:album|ep|single\s+on\s+vinyl|mixtape)\b'),
    'motion picture production': ('film & video,film-video',
        r'\b(?:fund\w*|shoot\w*|filming|produc\w+|complet\w+|finish\w*|film\s+school|direct\w+|premier\w+|rewrit\w+|post.production\s+of|work\s+on|feature.length|student)\s+(?:(?:our|my|the|this|an?|its|new|original|debut|first|second|self.funded|own|feature.length|indie|independent|award.winning|graduate|thesis|next|nonprofit|experimental|animated|narrative|comedy|short)\s+){0,6}(?:short\s+film|feature\s+film|documentary|motion\s+picture|student\s+film|thesis\s+film|comedy\s+film)\b|\b(?:a|this|the)\s+(?:short\s+film|documentary|feature\s+film)\s+(?:about|following|exploring|based\s+on\s+the\s+true\s+story\s+of)\b'),
    'specific food or hospitality project': ('food,design,crafts',
        r'\b(?:food\s+(?:truck|cart)|coffee\s+(?:shop|roastery)|brew\s+pub|ice\s+cream\s+(?:shop|parlor|truck)|bakery|vegan\s+restaurant|craft\s+brewery|tap\s+room|doughnut\s+shop|catering\s+company|commercial\s+kitchen)\s+(?:in|for\s+(?:my|our)|serving|that\s+(?:will\s+)?serves?)\b|\b(?:open\w*|buy\w*|fund\w*|start\w*|launch\w*|run\w*|build\w*|turn\s+\w+\s+into)\s+(?:(?:our|your|my|an?|the|new|first|own|local|small|community|artisan|artisan.al|organic|mobile|family|run)\s+){0,6}(?:food\s+(?:truck|cart)|coffee\s+(?:shop|roastery)|ice\s+cream\s+(?:shop|parlor|truck)|craft\s+brewery|tap\s+room|doughnut\s+shop|catering\s+company|commercial\s+kitchen|bakery|restaurant)\b'),
    'textile with specified use or material': ('fashion,design,crafts',
        r'\b(?:recycl\w+|organic|washable|compostable|breathable|waterproof|lightweight|embroidered|reflective|handmade|hand.knit|handcrafted|bespoke|tailored|slim.fit|cotton|merino|winter|wool|weatherproof|ethically\s+made|sustainabl\w*|made.to.measure|self.cleaning|printed)\s+(?:(?:high|quality|durable|warm|organic|recycled|colourful|custom|premium|waterproof|contemporary|casual|soft|fashionable|cotton|denim|leather|wool|men.s|women.s|kids.|baby)\s+){0,4}(?:jeans|leggings|socks|underwear|t.shirts?|bikinis?|swimwear|jackets?|hoodies?|polo\s+shirts?|yoga\s+pants|leggings|dress\s+shirts?|baby\s+clothes|rain\s+coats?|bow\s+ties?|towels?|napkins?|bedsheets?|pillowcases?)\b'),
    'publication with named nonfiction form': ('publishing,journalism,photography,comics',
        r'\b(?:publish\w+|print\w+|complet\w+|writ\w+|distribut\w+|release|finish\w*|fund\w*|copy\s+of)\s+(?:(?:our|your|my|an?|this|the|new|first|own|original|illustrated|hardcover|paperback|biographical|full.color|upcoming)\s+){0,6}(?:memoir|cookbook|recipe\s+book|book\s+of\s+poems|poetry\s+book|biography|autobiography|photo\s+essay|travelogue|music\s+magazine|student\s+newspaper)\b'),
    'named physical or digital tool used for a specific non-game operation': ('technology,design,crafts,photography,food',
        r'\b(?:turn\s+(?:your\s+)?food\s+waste\s+into\s+compost|brew\s+(?:your\s+)?(?:own\s+)?beer\s+at\s+home|dry\s+(?:your\s+)?(?:clothes|laundry)\s+faster|insulat\w+\s+(?:your\s+)?(?:water\s+bottle|coffee\s+mug)|monitor\w*\s+(?:your\s+)?(?:blood\s+pressure|electricity\s+consumption|air\s+quality|blood\s+sugar)|measure\w*\s+(?:your\s+)?(?:water\s+usage|blood\s+oxygen|body\s+temperature|soil\s+moisture)|track\w*\s+(?:your\s+)?(?:fuel\s+consumption|sleep\s+patterns|menstrual\s+cycle)|remov\w+\s+(?:pet\s+hair|wine\s+stains|water\s+stains)\s+from|recharg\w+\s+(?:your\s+)?(?:car\s+battery|electric\s+bike|toothbrush)|charg\w+\s+(?:your\s+)?(?:phone|smartphone|iphone)\s+wireless\w*|record\w+\s+(?:your\s+)?(?:blood\s+glucose|guitar\s+practice|electricity\s+use))\b')
}
rules = [(basis,set(cats.split(',')),re.compile(expr,re.I)) for basis,(cats,expr) in rules.items()]
matches,held={},set()

with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    for i,ar,ix,day,title,pitch,category in db.execute('select w.* from witness w join project p on p.id=w.id where not p.protected'):
        if i in guard: continue
        category=category.replace('%20',' ')
        txt=title+' '+pitch
        if HOLD.search(txt) or MIX.search(txt) or extra.search(txt) or (category.startswith(('publishing','journalism','comics')) and BOOK_HOLD.search(txt)):
            held.add(i)
            continue
        if i in matches or len(re.findall(r'[^\W\d_]+',pitch)) < 7:
            continue
        for basis,cats,rule in rules:
            if category.split('/')[0] in cats and (hit:=rule.search(pitch)):
                matches[i]=(ar,ix,day,title,pitch,category,basis,hit.group())
                break
    batches,audit=defaultdict(list),defaultdict(list)
    for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
        if i in held or i not in matches or i in {575729234,1227792628}: continue
        ar,ix,day,title,pitch,category,basis,proof=matches[i]
        batches['early' if date[:4]<='2018' else 'later'].append([i,date,ar,ix,url,day,title,category,basis,proof,src,index])
        audit[basis].append([sha256(str(i).encode()).hexdigest()[:14],i,title,proof,pitch])

for group,rows in batches.items():
    (root/f'pass5-{group}.ndjson').write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
(root/'pass5-audit.json').write_text(json.dumps({tag:sorted(rows)[:18] for tag,rows in audit.items()},ensure_ascii=False))
print({group:len(rows) for group,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()})
