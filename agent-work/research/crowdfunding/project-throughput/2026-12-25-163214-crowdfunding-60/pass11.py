"""Specific creator-described non-RPG deliverables from archived Kickstarter records."""
from collections import defaultdict, Counter
from hashlib import sha256
import json,re,sqlite3
from pass10 import guard, ambig, MIX, root
from pass4 import HOLD
for line in (root/'readback-tenth/refs.tsv').read_text().splitlines():
    ix,_,_,platform,*_=line.split('\t')
    if platform=='Kickstarter':
        for row in map(json.loads,(root/'readback-tenth'/f'{ix}.ndjson').open()):
            guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
rules = [
('recorded music',r'music|film & video|publishing',r'\b(?:debut|sophomore|first|second|third|new|upcoming|studio|full[- ]length|original|solo|live|acoustic|gospel|jazz|blues|hip[- ]hop|punk|rock|metal|country)\s+(?:music\s+)?(?:album|EP)\b|\b(?:record|recording|mastering|mixing|releas\w+|produc\w+)\b.{0,34}\b(?:songs|singles|album|music video)\b|\b(?:album|EP)\b.{0,28}\b(?:vinyl|CDs?|tracks|songs|studio|recording|mixing|mastering)\b'),
('film production',r'film & video|theater|photography|comics|art',r'\b(?:short|feature[- ]length|animated|narrative|independent|experimental|indie|documentary|student|comedy|drama|horror|silent|thesis)\s+(?:short\s+)?films?\b|\b(?:film|movie|documentary|web series)\b.{0,36}\b(?:directed by|starring|following|follows|tells the story|post[- ]production)\b|\b(?:shoot\w*|film\w*|direct\w*|screen\w*|complet\w*|produc\w*)\b.{0,40}\b(?:our|my|the|this)\s+(?:new\s+)?(?:documentary|film|movie|webseries)\b'),
('food',r'food|design|crafts',r'\b(?:food truck|mobile bakery|craft brewery|microbrewery|coffee roaster|coffee shop|tea shop|vegan bakery|commercial kitchen|farmers?\x27? markets?|community garden|community supported agriculture|hot sauces?|pepper sauces?|organic chocolate|small[- ]batch chocolate|homemade jams?|organic farm|raw honey|cookbook)\b'),
('apparel and accessories',r'fashion|design|crafts|technology',r'\b(?:trucker hats?|trucker caps?|leather handbags?|leather wallets?|leather belts?|leather backpacks?|leather jackets?|leather boots?|summer dresses?|bathing suits?|swimwear|men\x27s underwear|sports bras?|wedding dresses?|fashion collections?|merino wool (?:socks|shirts)|running shoes|flip[- ]flops|printed t[- ]shirts|screen[- ]printed (?:tees|shirts)|canvas tote bags?|silk scarves|silk ties|mechanical watches|automatic watches|sterling silver (?:rings?|necklaces?|earrings?|bracelets?))\b'),
('device usage',r'design|technology|crafts|photography',r'\b(?:screen protectors?|phone cases?|wireless charg\w+|iphone charg\w+|headphone amplifiers?|bluetooth speakers?|camera straps?|camera mounts?|telephoto lens\w*|solar panel\w*|solar charg\w+|electric skateboards?|bike lights?|bicycle locks?|bike helmets?|waterproof backpacks?|guitar pedals?|guitar amplifiers?|aquarium lights?|window blinds|portable grills?|coffee grinders?|electric toothbrush\w*|body pillows|computer mice|laptop stands?|usb flash drive\w*|key organizers?|keychain flashlights?)\b'),
('written work',r'publishing|comics|journalism|art|photography',r'\b(?:comic book series|poetry collection|collection of poems|book of poems|collection of short stories|short story collection|historical novel|romance novel|mystery novel|debut novel|literary magazine|illustrated (?:children\x27s|picture) book|children\x27s picture book|cookbook|autobiographical memoir|photography book|photo book|photographic book|graphic memoir)\b|\b(?:memoir|novel|picture book)\b.{0,25}\b(?:follows|tells|about|chronicles)\b'),
('performance',r'theater|dance|art|music|film & video',r'\b(?:dance company|dance performances?|dance festival|dance production|ballet company|dance theater|theatrical production|stage production|musical theater|fringe festival|theatre festival|stage play|puppet shows?|puppet theater|symphony orchestra|chamber music concert|choral concert|stand[- ]up comedy (?:special|show))\b'),
('software entertainment',r'games|technology|design',r'\b(?:2d|3d|side[- ]scrolling|pixel[- ]art|retro)\s+(?:action\s+)?(?:platformer|shooter|puzzle game)\b|\b(?:first[- ]person shooter|shoot[- ]em[- ]up|fps game|steam early access|android game|ios game|virtual reality headset|nintendo switch (?:game|release))\b'),
]
rules=[(tag,re.compile(r'^(?:'+cat+r')(?:/|$)'),re.compile(pattern,re.I)) for tag,cat,pattern in rules]
# An alternate witness naming a tabletop or regional application overrides all exclusions.
sensitive=re.compile(r'\b(?:DnD|Dungeons & Dragons|\d+th ed\w*|table[- ]?top|board games?|card games?|magic system|wargam\w*|wilderness|regional|campaign setting|atlas|mapmaking|role playing|roleplaying|character sheets?|gamemaster|solo game|adventure module|virtual table\w*|location generator)\b',re.I)
def main():
    matches=defaultdict(list)
    held=set()
    with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
        for i,ar,ix,day,title,pitch,cat in db.execute('select * from witness'):
            if i in guard or i in {1201928870,164302706,1674256584,2143162537}: continue
            txt=title+' '+pitch
            if MIX.search(txt) or ambig.search(txt) or HOLD.search(txt) or sensitive.search(txt):
                held.add(i);continue
            if title.strip().casefold()==pitch.strip().casefold() or len(pitch.split())<6:continue
            for tag,condition,rule in rules:
                m=rule.search(pitch)
                if condition.search(cat) and m and not (tag == "written work" and re.search(r"\bvisual novel\b",txt,re.I)):
                    matches[i].append((ar,ix,day,title,pitch,cat,tag,m.group()))
                    break
        parts,audit=defaultdict(list),defaultdict(list)
        for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
            if i in held or protected or i not in matches:continue
            ar,ix,day,title,pitch,cat,tag,proof=matches[i][0]
            part='early' if date[:4]<='2018' else 'later'
            parts[part].append([i,date,ar,ix,url,day,title,cat,tag,proof,src,index])
            audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,title,proof,pitch])
    for part,rows in parts.items():
        (root/('pass11-'+part+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
    (root/'pass11-audit.json').write_text(json.dumps({tag:sorted(rows)[:30] for tag,rows in audit.items()},ensure_ascii=False))
    print({name:len(rows) for name,rows in parts.items()},{tag:len(rows) for tag,rows in audit.items()})
if __name__=='__main__':main()
