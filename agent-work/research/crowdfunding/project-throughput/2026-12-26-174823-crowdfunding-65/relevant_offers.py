"""Find positively asserted offers. Every suggestion retains the source text and evidence span."""
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit
archive=Path(sys.argv[1])
before=Path(sys.argv[2])
guard_ids=set()
guard_routes=set()
for name in sys.argv[3:]:
    for path in (before / name).glob("kickstarter-*.ndjson"):
        for line in path.open():
            r=json.loads(line)
            guard_ids.add(r["native_id"])
            guard_routes.add(urlsplit(r["canonical_url"]).path.strip("/").casefold())
# A named offer in the title and two different observations about its funded object in the pitch.
rules = [
    ("Directed non-fiction or podcast",r"\b(?:podcast|webcast|video blog|documentary|docu.series|docuseries|film about|film festival|live recording|video series|video podcast)\b",
     r"\b(?:episode\w*|interview\w*|document\w*|journalis\w*|podcast\w*|storytelling|feature|broadcast\w*|on.air|cut|subtitl\w*|edit\w*|archive\w*|record\w*|filmmak\w*|shoot\w*|trailer|footage|equip\w*|series)\b",
     r"\b(?:film\w*|research\w*|director\w*|viewers?|editing|host\w*|airwaves|studio|prod\w*|record\w*|publicat\w*|distribut\w*|video\w*|cinema\w*|episodes?)\b"),
    ("Designed garment or adornment",r"\b(?:eyewear|sunglasses|bracelet\w*|earrings|t.shirt\w*|sneaker\w*|activewear|sportswear|shapewear|sweatshirt\w*|jacket\w*|bikini\w*|swimwear|jeans|backpack\w*|jewellery\s+(?:brand|line)|yoga pants)\b",
     r"\b(?:textile\w*|cotton|canvas|leather|durabl\w*|linen|lightweight|waterproof|color\w*|size\w*|yoga|stretch\w*|material\w*|jewel\w*|styl\w*|metal\w*|gem\w*|silk|beads?|frame\w*|lens\w*|straps?|zipper\w*|sew\w*|sewn|knit\w*|woven|button\w*|screen.print\w*)\b",
     r"\b(?:wear\w*|fashion\w*|design\w*|manufactur\w*|product\w*|durabl\w*|fabric\w*|sourc\w*|carr\w*|accessor\w*|craft\w*|print\w*|garment\w*|clothing|optical|fitt\w*|comfort\w*)\b"),
    ("Named food production or service",r"\b(?:foods?|chocolates?|coffee|bakehouse|biscuit\w*|cookies?|ice.cream|chili sauce|barbecue sauce|breakfast cereal|kombucha|restaurant|tea shop|farmers? market|kitchen|brewery|candies|popcorn|pastr(?:y|ies))\b",
     r"\b(?:ingredients?|flavou?r\w*|cooking|baking|milk|vegetabl\w*|grains?|loaves|recipe\w*|chefs?|produce|menu\w*|tasting|brewing|beans|organic|gourmet|vanilla|kitchen|sauc\w*|chocolate|sugar|nutrition\w*|flour|spice\w*|ferment\w*|dish\w*|restaurant)\b",
     r"\b(?:food\w*|delicious|eat\w*|drink\w*|coffee|brew\w*|culinary|cook\w*|bak\w*|packag\w*|bottl\w*|prepar\w*|serve\w*|sale\w*|market\w*|retail|shop|vendor\w*|tast\w*|menu|caf[eé]|roast\w*)\b"),
    ("Named physical photography offer",r"\b(?:photographs?|photographer|photography|photobook|photographic|film camera|portrait\w*|photo(?:\s+|-)album|gallery|darkroom)\b",
     r"\b(?:camera\w*|photograph\w*|images?|portrait\w*|capture\w*|document\w*|black.and.white|lens\w*|images?|photos|studio|35mm|film\w*|exhib\w*)\b",
     r"\b(?:print\w*|exhib\w*|art\w*|portrait\w*|projects?|piece\w*|shoot\w*|photograph\w*|visual\w*|show\w*|collection|architect\w*|landscape\w*|wedding\w*|editorial|photobook\w*)\b"),
    ("Digitally delivered field-specific service",r"\b(?:job board|social network|language learning|fitness app|delivery app|booking app|food ordering|dining app|newsletter|job search|language course|training course|online education|health app|calendar app|budget\w* app|attendance app|messaging app|dating app|school app|social app|emergency app|pregnancy app|study app)\b",
     r"\b(?:mobile|web\w*|ios|android|platform|app\w*|online|interface|smartphone\w*|softwar\w*|service\w*|email|lesson\w*|training)\b",
     r"\b(?:student\w*|counsel\w*|tutor\w*|language\w*|employer\w*|emplo\w*|learning|workout\w*|fit\w*|nutrition|lesson\w*|scheduling|calend\w*|stud\w*|budget\w*|famil\w*|doctor\w*|health\w*|messag\w*|book\w*|dining|eat\w*|food\w*|deliver\w*|users?|medical|exercise|course\w*|school\w*)\b"),
]
compiled=[(kind, re.compile(t,re.I),re.compile(a,re.I),re.compile(b,re.I)) for kind,t,a,b in rules]
hold=re.compile(r"\b(?:cloth map|maps?|atlas|gaming|games?|guide to exploration|role.?play\w*|(?:dungeons? and|d&d)|dice|third.party|spell\w*|ttrpg|rpg\w*|table.?top|fantas\w*|dungeons?|hex\w*|miniature\w*|kickstart(?:er)? again|r[ée]launch\w*|previous campaign|licen[cs]\w*|also include\w*|merchandise|merch\w*|parallel campaign|mixed.media|escape room|promo cards?|film character)\b",re.I)
affirm=re.compile(r"\b(?:fund\w*|help\w*|fundrais\w*|mak\w*|creat\w*|releas\w*|publish\w*|produc\w*|donat\w*|pledge\w*|support\w*|open\w*|develop\w*|build\w*|start\w*|we (?:will|are|want|need|aim|can)|our|my|this (?:campaign|project|app|documentary|clothing line))\b",re.I)
by_type=Counter()
with gzip.open(archive,"rt") as file:
    for line in file:
        r=json.loads(line)
        if r["native_id"] in guard_ids or urlsplit(r["canonical_url"]).path.strip("/").casefold() in guard_routes:
            continue
        title=r["title"]
        pitch=r["pitch"]
        if hold.search(title+" "+pitch) or not affirm.search(pitch):continue
        matched=[]
        for kind,t,a,b in compiled:
            tt=t.search(title)
            if tt is None:continue
            aa=list(a.finditer(pitch))
            bb=list(b.finditer(pitch))
            pair=next(((x,y) for x in aa for y in bb if x.end()<=y.start() or y.end()<=x.start()),None)
            if pair: matched.append((kind,tt.group(),pair[0].group(),pair[1].group()))
        if len(matched)!=1:continue
        kind,m,span1,span2=matched[0]
        print(json.dumps({**r,"rule":kind,"form_in_title":m,"confirmation_spans":[span1,span2]},ensure_ascii=False))
        by_type[kind]+=1
print(json.dumps(by_type),file=sys.stderr)
