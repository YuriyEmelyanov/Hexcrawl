"""Specific physical, food and publication nouns corroborated by two authored fields."""
import json,re,sqlite3
from collections import defaultdict,Counter
from hashlib import sha256
from pathlib import Path
from review_stock import root
from pass4 import guard,HOLD

hold=re.compile(r"(?i)\b(?:combinations?\s+for\s+role\s+play|campaign\s+companion|terrain\s+tiles?|tile\s+set|paper\s+figures|for\s+gaming|classic\s+fantasy|dungeon|game\s+book|gaming|native\s+maps?|map\s+tools?|game\s+map|collector.s\s+rulebook|fantasy\s+system|retro\s+gaming|board\s+games?|miniatures?|story\s+generator|hex\s*map|map\s+generator|geographic\s+editor)\b|桌遊|桌游|六角格|テーブルトーク")
group={
 'ordinary physical stationary or homeware': ('art,crafts,design,technology,fashion',
   'coffee cup,coffee press,coffee grinder,coffee dripper,kitchen knife,kitchen timer,chef knife,pizza cutter,pizza stone,'
   'toothbrush,electric toothbrush,toothbrush holder,frying pan,storage jar,sauce pan,saucepan,tea infuser,teapot,dinner plate,salad bowl,'
   'tissue box,desk fan,night lamp,desk lamp,table lamp,lampshade,lamp shade,reading light,night light,bath mat,bookends,photo album,photo frame,'
   'tripod,drink coaster,grocery bag,cutting board,serving tray,fountain pen,ballpoint pen,ink pen,greeting cards,printed postcards,'
   'envelope opener,wrapping paper,paper napkins,rollerball pen,notebook cover,passport wallet,passport holder,cardholder,'
   'charging station,phone stand,mobile stand,usb charger,desktop charger,magsafe stand,phone holder,earbud holder,tablet holder,'
   'wall hooks,coat rack,clothes rack,clothes hanger,shower curtain,curtain rail,pencil sharpener,pencil case,teaspoon,'
   'measuring jug,measuring spoons,measuring cup,can opener,food container,soap dispenser,soap dish,pocket mirror,spice rack,makeup brush,'
   'silicone lid,travel adapter,wall socket,smart plug,ceiling light,door handle,trash bag,trash can,office chair,desk organiser,desk organizer'),
 'ordinary physical apparel or sport item': ('design,fashion,crafts,art,technology',
   'compression socks,ankle socks, running shorts,baseball cap, baseball cleats, rugby shorts,t shirts,t shirt, tank top,sports bra,'
   'sweatshirt,hoodie,windbreaker, rain jacket,raincoat,outerwear, hiking boots,steel toe boots,bike rack,bike light,carabiner clip,'
   'socks,shoe insoles,compression sleeve,swimsuit,bathing suit,bikini,base layer,shirt collar,bow tie,necktie,suspenders,cuff links,'
   'cufflinks,embroidered patch,lace blouse,large tote,tote bag,handbag,duffle bag,duffel bag,bike saddle,saddle bag,bike seat,'
   'underwear,zipper pouch,messenger bag,sports watch,watch strap,watchband,wrist watch,wristwatch,automatic watch,bracelet,'
   'eyewear,sunglasses,makeup case,travel pillow,luggage strap,luggage tag,stroller,messenger bag,training shoes,ski boots,yoga mat,'
   'roller skates,skateboard,bicycle racks,knee pads,travel suitcase,headphones,neck pillow,shoe rack,mittens,cycling cap'),
 'food offer named in both captions':('food',
   'pie shop,sandwich shop,coffee shop,coffeeshop,bakery,meadery,roastery,vegetable farm,kitchen garden,hot sauce,'
   'granola bars,protein bars,ice cream maker,ice cream shop,burrito,burger truck,restaurant,food truck,pizzeria,brewery,microbrewery,'
   'salad bar,juice bar,cold brew,cupcakes,sourdough bread,bakery cafe,espresso bar,coffee trailer,yogurt shop,taco truck,'
   'salad dressing,farmers market,chocolate covered,chocolate bar,iced tea,maize flour,beer cans,coffee beans,tea blends'),
 'specified conventional media noun':('publishing,film & video,film-video,photography,comics,journalism,theater,dance,music',
   'music video,dance performance,concert tour,wedding magazine,movie documentary,photo exhibition,'
   'photography exhibition,photo calendar,holiday calendar,holiday cookbook,wedding photo book,calendar of landscapes,'
   'orchestral concert,live concert,local newspaper,local news site,stage play,one woman show,'
   'orchestral score,ballet performance,stage adaptation,poetry magazine,photographic memoir'),
}

def normal(value):
    return ' '.join(re.findall(r"[^\W_]+",value.casefold()))

def token_pattern(words):
    options=sorted({normal(v) for v in words.split(',') if normal(v)},key=lambda word:-len(word))
    return re.compile(r'\b(?:'+ '|'.join(re.escape(v) for v in options)+r')\b')

compiled={k:(cat.split(','),token_pattern(terms)) for k,(cat,terms) in group.items()}
for name in ('purpose4-early','purpose4-later','curated4','curated4-held'):
    for row in map(json.loads,(root/(name+'.ndjson')).open()):
        guard.add(row[0] if isinstance(row,list) else row['native_id'])

with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    matches,held={},set()
    for i,ar,ix,day,t,p,c in db.execute('select w.* from witness w join project p on p.id=w.id where not p.protected'):
        if i in guard:continue
        txt=t+' '+p
        if HOLD.search(txt) or hold.search(txt):
            held.add(i);continue
        if i in matches or len(re.findall(r'[^\W\d_]+',p))<4:continue
        nt,np=normal(t),normal(p)
        for tag,(cat,pattern) in compiled.items():
            if c.split('/')[0] not in cat:continue
            if (m:=pattern.search(nt)) and re.search(r'\b'+re.escape(m.group())+r'\b',np):
                matches[i]=(ar,ix,day,t,p,c,tag,m.group())
                break
    batches=defaultdict(list)
    audit=defaultdict(list)
    for i,date,u,src,idx,flag in db.execute('select * from project order by utc,id'):
        if i in held or i not in matches:continue
        ar,ix,day,t,p,c,tag,n=matches[i]
        name='paired4-early' if date[:4]<='2018' else 'paired4-later'
        batches[name].append([i,date,ar,ix,u,day,t,c,tag,n,src,idx])
        audit[tag].append([sha256(str(i).encode()).hexdigest()[:12],i,t,n,p])
for name,rows in batches.items():
    (root/(name+'.ndjson')).write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in rows))
(root/'paired4-audit.json').write_text(json.dumps({tag:sorted(rows)[:16] for tag,rows in audit.items()},ensure_ascii=False))
print({name:len(rows) for name,rows in batches.items()},{tag:len(rows) for tag,rows in audit.items()},flush=True)
