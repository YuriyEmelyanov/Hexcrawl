"""Conservative screening of concrete offer types in the residual creator-text index."""
import json,re,sqlite3
from collections import defaultdict, Counter
from hashlib import sha256
from review_stock import root
from stocked_portfolio import prior_ids

R={
 "ordinary cards or bound tabletop format": ({"games","design","art"}, r"\b(?:traditional|standard|classic|custom|customized|poker.sized|hand.drawn|limited.edition|bicycle|full)\s+(?:(?:edition|illustrated|collectible|custom|customized|hand.drawn|poker.size|poker.sized)\s+){0,3}(?:playing\s+cards?|poker\s+cards?|deck\s+of\s+playing\s+cards?)\b|\b(?:52|54)\s*(?:standard\s+|custom\s+)?(?:playing\s+)?cards\b|\b(?:custom|traditional|illustrated|bicycle)\s+poker\s+deck\b|\b(?:four|4)\s+(?:traditional\s+|standard\s+)?suits\b"),
 "digital entertainment": ({"games","technology"}, r"\b(?:2d|3d|first.person|third.person|side.scrolling|pixel.art|retro.style|multiplayer)\s+(?:(?:multiplayer|shooter|arcade|action|adventure|horror|survival|space|sports|physics|puzzle|scrolling|videogame|video)\s+){0,4}(?:video\s+game|shooter|fps|platformer|racer|computer\s+game)\b|\b(?:steam\s+greenlight|xbox\s+live\s+arcade|available\s+on\s+steam|currently\s+on\s+steam|release\s+on\s+(?:steam|playstation|nintendo\s+switch))\b"),
 "standalone consumer software": ({"technology","design"},r"\b(?:app|application)\s+(?:that\s+(?:allows|lets|helps|reminds|makes|will|tracks|connects)|to)\b.{0,57}\b(?:learn\s+languages?|take\s+pictures\s+of\s+clothing|learn\s+(?:a\s+)?(?:foreign\s+)?language|find\s+jobs|track\s+(?:your\s+)?(?:workouts|calories|calorie\s+intake|expenses|blood\s+pressure|periods|sleep|medications?|mileage|hydration)|book\s+(?:flights|hotels|a\s+taxi)|manage\s+(?:(?:your|their)\s+)?(?:expenses|invoices|personal\s+finances|pregnancy|appointments)|order\s+(?:takeout|food\s+from\s+restaurants)|record\s+(?:voice\s+memos|phone\s+calls)|learn\s+(?:maths?|mathematics)|practice\s+(?:pronunciation|mindfulness|meditation))\b"),
 "consumer food or venue with precise item": ({"food","community"},r"\b(?:sandwich|cheesesteak|hot\s+dog|chicken|hamburger|pizza|hamburgers?|taco|burrito|sushi|noodle|coffee|cupcake|pastry|dessert|ice\s+cream|smoothie|burger|doughnut|gelato|yogurt|popcorn|candy|chocolate|cheese)\s+(?:stand|cart|bar|shop|parlor|parlour|stall|factory|parlor|restaurant|kitchen|truck|trailer|business|company)\b|\b(?:artisan\s+bakery|catering\s+business|gluten.free\s+(?:bread|bakery|pastries)|vegan\s+(?:sandwiches|ice\s+cream|restaurant)|cheesesteak\s+sandwiches|chocolate\s+truffles|bakery\s+in\s+[A-Z][a-z]+|homemade\s+(?:salsa|soups|cakes?|sauces?|doughnuts|cookies))\b"),
 "named calendar, periodical or conventional media": ({"publishing","comics","journalism","photography"},r"\b(?:weddings?\s+(?:magazine|planning\s+guide)|wedding\s+photography\s+book|film\s+criticism\s+(?:book|magazine)|daily\s+meal\s+planner|school\s+year\s+planner|academic\s+planner|\d{4}\s+(?:wall\s+)?calendar|wall\s+calendar\s+(?:of|featuring)|cooking\s+magazine|fashion\s+magazine|art\s+magazine\s+(?:for|about)|\d{4}\s+(?:daily\s+|weekly\s+)?planner|poems\s+(?:by|about|for|and\s+short\s+stories)|(?:literary|poetry)\s+review)\b"),
 "actual screen production": ({"film & video","film-video"},r"\b(?:music\s+video\s+(?:for|by|about|production)|dystopian\s+music\s+video|episode\s+of\s+our\s+(?:youtube\s+|comedy\s+|web\s+)?(?:series|documentary)|\d+\s*(?:-|\s)minute\s+(?:film|short|documentary|pilot)|pilot\s+for\s+(?:my|our|a)\s+(?:sitcom|television\s+series|tv\s+series|youtube\s+series|comedy\s+series)|(?:short|indie|independent|experimental)\s+documentary\s+(?:film|project|about)|shooting\s+(?:my|our)\s+(?:first\s+)?(?:movie|music\s+video)|film\s+and\s+television\s+production)\b"),
 "fixed physical devices": ({"technology","design","art","fashion","crafts"},r"\b(?:garage\s+door\s+opener|vinyl\s+(?:toy|art\s+figure|action\s+figure)|sofubi\s+(?:vinyl\s+)?toy|art\s+toy\s+(?:made|designed|crafted|inspired)|cremation\s+urn|gutter\s+(?:cleaning\s+tool|scoop|cleaner|rake)|(?:medical\s+data|emergency\s+medical\s+information)\s+on\s+a\s+dog\s+tag|sports\s+compression\s+apparel|tactical\s+apparel\s+line|refrigerated\s+beverage\s+cooler|beverage\s+cooler|urn\s+for\s+(?:ashes|cremated\s+remains)|smart\s+vehicle\s+garage|quick.release\s+bicycle\s+pedals|dinnerware\s+collection|posters?\s+(?:of\s+portraits|for\s+classrooms|of\s+space\s+flight)|office\s+whiteboard)\b"),
}
CHECK={k:(cat,re.compile(rx,re.I)) for k,(cat,rx) in R.items()}
exception=re.compile(r'(?i)\b(?:board\s+game\s+companion|card\s+game\s+companion|campaign\s+setting|portable\s+tabletop|worldbuilding|printed\s+terrain|tabletop|game\s+masters?|gm\s+screen|play\s+mats?|5e|dungeons?|role[\s-]*playing|ttrpg|hex\w*|modular\s+terrain|battle\s*map|map\s+editor|map\s+generator|adventure\s+module|vtt)\b')
physical_mix=re.compile(r'(?i)\b(?:physical\s+game|minis|companion\s+game|table\s*top|cards\s+game|card\s+game|print.and.play|game\s+rules|paper\s+version|paper\s+game|playing\s+aid)\b')
standard_cards=re.compile(r"(?i)\b(?:playing\s+cards?|poker\s+(?:deck|cards?)|four\s+suits|4\s+suits|cardistry|bridge.sized|poker.sized|uspcc)\b")
mixed_cards=re.compile(r"(?i)\b(?:character\s+(?:creation|sheet|builder)|creation\s+cards?|tarot|oracle\s+(?:system|mode|deck)|narrative\s+(?:system|rules)|solo\s+adventure|encounter\s+cards?|storytelling\s+(?:game|system)|adventure\s+game)\b")
sublevel=re.compile(r"\b(?:video.games?|mobile.games?)\b",re.I)
digital_context=re.compile(r'(?i)\b(?:steam|xbox|android|ios|windows|nintendo|unity|playstation|mobile|unreal|keyboard|controller|pc)\b')
prior=prior_ids()
for name in ("creator-purpose-early","creator-purpose-later"):
    p=root/(name+'.ndjson')
    if p.exists():
        prior.update(json.loads(row)[0] for row in p.open())
out=defaultdict(list)
examples=defaultdict(list)
with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    hit={}
    held=set()
    for i,source,index,day,title,pitch,category in db.execute('select w.* from witness w join project p on p.id=w.id where not p.protected'):
        if i in prior or len(re.findall(r"[^\W\d_]+",pitch))<6:continue
        txt=' '.join((title+' '+pitch).split())
        if exception.search(txt):
            held.add(i)
            continue
        if i in hit:continue
        cat=category.split('/')[0]
        for tag,(allowed,pattern) in CHECK.items():
            if cat not in allowed or not (m:=pattern.search(txt)):continue
            if tag=='digital entertainment' and (physical_mix.search(txt) or not (sublevel.search(category) or digital_context.search(txt))):continue
            if tag.startswith('ordinary cards') and (physical_mix.search(txt) or mixed_cards.search(txt) or not standard_cards.search(txt)):
                continue
            hit[i]=source,index,day,title,category,tag,m.group(),pitch
            break
    for i,date,url,source,index,_ in db.execute('select * from project order by utc,id'):
        if i in held or i not in hit:continue
        ar,idx,day,t,cat,tag,m,p=hit[i]
        name='explicit-form-early' if date[:4]<='2018' else 'explicit-form-later'
        out[name].append([i,date,ar,idx,url,day,t,cat,tag,m,source,index])
        examples[tag].append([sha256(str(i).encode()).hexdigest()[:10],i,t,m,p])
for name,rows in out.items():
    (root/(name+'.ndjson')).write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in rows))
(root/'portfolio-explicit-audit.json').write_text(json.dumps({tag:sorted(rows)[:16] for tag,rows in examples.items()},ensure_ascii=False,indent=2))
print({name:len(rows) for name,rows in out.items()}, {tag:len(rows) for tag,rows in examples.items()})
