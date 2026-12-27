"""Reopen residual campaigns only where their archived creator pitch specifies an offer."""
import json,re,sqlite3
from collections import Counter,defaultdict
from hashlib import sha256
from review_stock import root
from stocked_portfolio import prior_ids

specs = {
 "film_or_video": ({"film & video","film-video"},
   r"\b(?:our|my|this|the)\s+(?:first\s+|new\s+|next\s+|final\s+|independent\s+|latest\s+)?(?:script|screenplay|production|filmmaking|filming|movie|film|pilot|cinematograph\w+|stop.motion\s+animation)\b|\b(?:on\s+screen|on\s+set|on\s+location|film\s+festivals?|movie\s+theat(?:er|re)s?|film\s+school|behind\s+the\s+camera|cast\s+and\s+crew|crew\s+and\s+cast|actors?\s+and\s+actresses|movie\s+premiere|film\s+premiere|theatrical\s+release|cinematic\s+short|\d+\s+minutes?\s+long)\b",
   r"\b(?:film|films|filming|movie|movies|documentary|cinematograph\w+|screenplay|cinema|premiere|pilot\s+episode|screening|short\s+film|director\s+of\s+photography|film\s+maker)\b"),
 "music_record_or_show": ({"music"},
   r"\b(?:record|recording|pressing|mastering|producing|releas\w+|fund\w*|finish\w*|launch\w*|mak\w+|pay\w*\s+for|tour\w*|mixing)\b.{0,32}\b(?:vinyl|studio|music|song\w*|symphon\w+|composition\w*|record|tracks?|concerts?|ep|albums?|cd|mix\w*|mixtape)\b",
   r"\b(?:vocals?|bands?|choirs?|music|jazz|piano|guitars?|percussion|songs?|repertoire|tunes?|sing(?:er|ing|ers)|albums?|mixtape|symphon\w+|orchestra|tracks?|musicians?|vinyl)\b"),
 "live_stage_or_class": ({"theater","dance"},
   r"\b(?:stage|present\w*|premier\w*|fund\w*|launch\w*|help\s+us|perform\w*|rehears\w*|new\s+|produce\w*|production\s+of|put\s+on)\b.{0,35}\b(?:play|musical|performance\w*|production\w*|dance\w*|show|recital|piece|theat(?:er|re)|festival|choreograph\w+|opera|ballet)\b",
   r"\b(?:one.act|one.man\s+show|rehears\w*|performing\s+arts|theat(?:er|re)|dancers?|on\s+stage|ballet|actors?|choreograph\w+|circus|opera|recital|plays?\s+by|concert\s+hall)\b"),
 "physical_digital_nonfiction": ({"publishing","journalism","photography","comics"},
   r"\b(?:print\w*|writ\w+|publish\w+|record\w*|fund\w*|make|produc\w+|self.publish\w+|illustrat\w*|design\w*)\b.{0,32}\b(?:books?|podcasts?|zines?|magazines?|novels?|collection|anthology|diary|letters|newsletter|documentary|series|newspaper)\b",
   r"\b(?:cookbook|poems?|memoir|poetry|journalism|newspaper|photographs?|recipe\w*|short\s+stories|essays?|childr[\w’']+\s+(?:literature|book)|novel|spoken\s+word|webcomics?|autobiograph\w+|biograph\w+|photojournalis\w*)\b"),
 "fixed_art_production": ({"art","photography","crafts"},
   r"\b(?:gallery|curat\w+|paint\w*|mural|portraits?|ceramic\w*|darkroom|sculpt\w*|photograph\w+|printmak\w+|silkscreen\w*|pottery|crochet\w*|weav\w+|quilt\w*)\b.{0,42}\b(?:class\w*|series|show|exhibit\w*|collection|workshop|artist|artist\s+residency|firing|kiln|portrait|photo\s+book|paintings?|mural|porcelain|stoneware)\b|\b(?:photograph\w+|sculpt\w+|paint\w+|draw\w*|crochet\w*)\b.{0,36}\b(?:portraits?\s+of|pictures?\s+of|porcelain|pottery|mural|at\s+a\s+gallery)\b",
   r"\b(?:kiln|porcelain|pottery|sculptur\w+|ceramics?|landscape\s+photography|darkroom|artist\s+residency|gallery|portrait\w*|paintings?|fine\s+art|mural|art\s+exhibit\w*|quilt\w*|silkscreen)\b"),
 "specific_purpose_trade": ({"food","community","technology","design","crafts"},
   r"\b(?:opening|open|start|start\s+up|launch|fund|support|working\s+on|building|build|convert|renovate|keep\s+open|bring\s+back|make)\b.{0,44}\b(?:bakeshop|coffeeshop|ice.cream\s+parlor|catering\s+company|bakery|florist|thrift\s+shop|mobile\s+market|health\s+clinic|public\s+library|public\s+garden|bike\s+shop|woodworking\s+shop|dog\s+grooming\s+bus|collegiate\s+rowing\s+club|bike\s+repair\s+studio|soup\s+kitchen)\b",
   r"\b(?:bake|baker|bakery|bread|coffee|flower\w*|community|boathouse|groom\w*|bike|health\s+clinic|farm\w*|cafe|bakeshop|soup\s+kitchen|public\s+library)\b")
}
patterns={code:(cats,re.compile(ex,re.I),re.compile(sup,re.I)) for code,(cats,ex,sup) in specs.items()}
not_about=re.compile(r'(?i)\b(?:arcade\s+game|interactive\s+(?:game|story|experience)|game\s+mechanic|video\s+game|board\s+game|card\s+game|gameplay|gamer|roleplaying|strategy\s+game|rulebook|hexcrawl|hex\s+map|tabletop|transmedia|multi.media\s+(?:universe|project)|campaign\s+world|map\s+tiles|book\s+and\s+game)\b')
generic=re.compile(r'(?i)\b(?:our production|the production|our pilot|this script|cinema|our filming)\b')

with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    ids=prior_ids()
    signal=defaultdict(list)
    hold=set()
    for key,source,index,day,title,pitch,category in db.execute('select w.* from witness w join project p on p.id=w.id where p.protected=0 order by p.utc,p.id'):
        title,pitch=' '.join(title.split()),' '.join(pitch.split())
        search=title+' '+pitch
        if key in ids or not title or len(re.findall(r"[^\W\d_]+",pitch))<6:
            continue
        if not_about.search(search):
            hold.add(key)
            continue
        for distinct,(cats,positive,corroborating) in patterns.items():
            if category.split('/')[0] not in cats:continue
            if (hit:=positive.search(pitch)) and (anchor:=corroborating.search(title)):
                signal[key].append((source,index,day,title,category,distinct,hit.group(),anchor.group(),pitch))
            elif (hit:=positive.search(title)) and (anchor:=corroborating.search(pitch)):
                signal[key].append((source,index,day,title,category,distinct,hit.group(),anchor.group(),pitch))
    batches=defaultdict(list)
    audit=defaultdict(list)
    for k,date,url,source,index,_ in db.execute('select * from project order by utc,id'):
        v=signal.get(k)
        if not v or k in hold:continue
        ar,idx,day,t,cat,tag,phrase,anchor,pitch=max(v,key=lambda e:(not generic.fullmatch(e[6]),len(e[6])+len(e[7]),e[0]!="wood"))
        if generic.fullmatch(phrase) and set(phrase.lower().split())&set(anchor.lower().split()):
            continue
        audit[tag].append((sha256(str(k).encode()).hexdigest()[:10],k,t,phrase,anchor,pitch))
        name='creator-purpose-early' if date[:4]<='2018' else 'creator-purpose-later'
        batches[name].append([k,date,ar,idx,url,day,t,cat,tag,phrase+' / '+anchor,source,index])
    for name,rows in batches.items():
        (root/(name+'.ndjson')).write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in rows))
    (root/'portfolio-offer-audit.json').write_text(json.dumps({tag:sorted(rows)[:18] for tag,rows in audit.items()},ensure_ascii=False,indent=2))
    print({name:len(rows) for name,rows in batches.items()}, {tag:len(rows) for tag,rows in audit.items()})
