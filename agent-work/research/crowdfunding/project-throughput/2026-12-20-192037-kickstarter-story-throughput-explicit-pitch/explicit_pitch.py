"""Review named and positively described projects across creative and technical categories."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import json
import re

from deliverable_pairs import exclude_inflight, regional, mixed
from pending import pending_ids, source_rows
from review import KS, tidy

root = Path(__file__).parent
families = {
    'tabletop-fixed-mechanic': (
        { 'games', 'crafts', 'design', 'art', 'comics', 'publishing' },
        r'\b(?:trading|collectible|classic|classic[- ]style|custom|standard|educational|matching|competitive|multiplayer)\s+card\s+games?\b|\b(?:card|tabletop|board)\s+games?\b',
        r'\b(?:match(?:ing)?\s+\w+\s+(?:pairs|cards)|complete\s+the\s+(?:sentence|phrase|caption|lyric)|'
        r'players?\s+(?:answer|vote|bid|guess|compete\s+to\s+guess)\w*\s+(?:on\s+|for\s+|the\s+)?(?:trivia|questions?|puns?|jokes?|memes?|captions?|words?)|'
        r'guess\w*\s+(?:as\s+many\s+|hidden\s+|the\s+|correct\s+)*(?:trivia|celebrity\s+names?|song\s+titles?|movies?|lyrics|memes?|phrases?|words?)|'
        r'(?:draft|deal|trade|discard|swap|match)\w*\s+(?:all\s+|their\s+|your\s+|the\s+|matching\s+|duplicate\s+|colou?red\s+){0,3}(?:cards?|suits?)\s+'
        r'(?:to\s+(?:win|score)|within\s+\d+|in\s+each\s+round)|'
        r'(?:licensed|licensed\s+official|official)\s+trading\s+card\s+(?:set|series|collection)|grid\s+of\s+letters|'
        r'(?:memorize|memorise|identify|recite|select)\s+(?:the\s+)?(?:national\s+flags|alphabet\s+letters))\b'
    ),
    'published-visual-story': (
        {'publishing','art','comics','photography'},
        r'\b(?:comic\s+book|graphic\s+(?:novel|novella|memoir)|webtoon|webcomic|manga\s+(?:comic|series|volume)|'
        r'colou?r(?:ing)?\s+books?|children[’\x27]s\s+(?:picture\s+)?books?|picture\s+books?|coffee\s+table\s+books?|'
        r'photography\s+books?|photo\s+books?|photobooks?|photographic\s+collections?|trade\s+paperbacks?)\b',
        r'\b(?:new|now|our|my|a|an|in|the|next|first|second|full[ -]colou?r|'
        r'this|vintage|special[ -]edition|illustrated|hardcover|paperback)\b.{0,45}\b(?:comic\s+books?|graphic\s+(?:novels?|memoirs?)|'
        r'webcomic|colou?r(?:ing)?\s+books?|coffee\s+table\s+books?|children[’\x27]s\s+books?|photobooks?|'
        r'photo\s+books?|picture\s+books?|trade\s+paperbacks?|'
        r'collect(?:s|ing)\s+(?:the\s+)?(?:first\s+|all\s+)?\d+\s+issues?)\b'
    ),
    'fixed-art-venue-or-printed-collectible': (
        {'art','crafts','design','fashion','photography','comics'},
        r'\b(?:enamel\s+(?:lapel\s+)?pins?|vinyl\s+stickers?|acrylic\s+charms?|art\s+(?:exhibition|installation|prints?)|'
        r'art\s+car|mutant\s+vehicle|woodcut\s+prints?|screenprints?)\b',
        r'\b(?:(?:(?:hard|soft|gold[ -]plated|glitter|gold\s+and\s+silver|black[ -]nickel|metallic|collectible|'
        r'limited(?:[ -]edition)?|weatherproof|waterproof|holographic|die[ -]cut|permanent|reflective)\s+){1,3}'
        r'(?:enamel\s+(?:lapel\s+)?pins?|vinyl\s+stickers?|acrylic\s+charms?|screenprints?)|'
        r'(?:physical|large[ -]scale|public|interactive\s+light|immersive\s+multimedia|community|outdoor)\s+'
        r'(?:art\s+installation|art\s+exhibit\w*|mural)(?:\s+at|\s+in|\s+for)|'
        r'(?:art\s+car|mutant\s+vehicle)\s+(?:to\s+take|for|at)\s+(?:the\s+)?(?:Burning\s+Man|Black\s+Rock\s+City))\b'
    ),
    'wearable-or-food-business': (
        {'food','design','fashion','crafts','technology'},
        r'\b(?:food\s+(?:truck|cart|trailer|business)|coffee\s+(?:cart|shop|roast\w*)|grocery\s+store|vegan\s+(?:food|cookbook)|'
        r'ice\s+cream\s+(?:cart|shop)|salons?|bakery|juice\s+bar|fountain\s+pen|clothes|jeans|swimwear|streetwear|nail\s+polish|footwear)\b',
        r'\b(?:(?:our|my|a|an|the|this)\s+(?:(?:first|new|latest|locally[ -]sourced|sustainable|organic|small[ -]batch|'
        r'handmade|vegan|plant[ -]based|hand[ -]roasted|artisan|gourmet|mobile|independent|custom|ethically[ -]made)\s+){0,3}'
        r'(?:food\s+(?:truck|cart|trailer)|coffee\s+(?:cart|shop|roastery)|juice\s+bar|sandwich\s+shop|'
        r'vegan\s+(?:bakery|cupcakes?|cookies?)|ice\s+cream\s+(?:cart|shop)|nail\s+polish\s+(?:brand|collection)|'
        r'(?:streetwear|swimwear|activewear|sportswear)\s+(?:label|brand|line)|fountain\s+pens?)|'
        r'(?:gluten[ -]free|small[ -]batch|artisan|organic|vegan)\s+(?:bread|biscuits|cakes?|cupcakes?|sauces?|popcorn|ice\s+cream|roasted\s+coffee))\b'
    ),
    'film-or-live-media': (
        {'film & video','art','theater','dance','music','journalism','photography','publishing','comics'},
        r'\b(?:video|film|documentary|series|sitcom|webseries|screenplay|cartoon|animation|short|'
        r'fringe|theat(?:er|re)|performances?|recital)\b',
        r'\b(?:un\s+cortometraggio|court[- ]métrage\s+(?:de|sur|qui)|long[- ]métrage\s+(?:de|sur|qui)|'
        r'mi\s+primer\s+cortometraje|nuestro\s+(?:documental|cortometraje)|mein\s+erster\s+kurzfilm|'
        r'film\s+documentaire\s+(?:sur|de)|'
        r'(?:short\s+|student\s+|feature[ -]length\s+|independent\s+|original\s+|animated\s+|a\s+|our\s+)+'
        r'(?:film|documentary|music\s+video|web[ -]?series|sitcom|animated\s+pilot|screenplay)\s+(?:about|by|on|that|starring|following|set\s+in|set\s+during)|'
        r'(?:fund(?:ing)?|finish\w*|film\w*|edit\w*|premier\w*|bring\w*)\s+(?:(?:our|the|this|my|a|an|first|debut|new|original)\s+){1,6}'
        r'(?:documentary|music\s+video|stage\s+show|puppet\s+show|opera|dance\s+recital)|'
        r'(?:our|the)\s+(?:official|first|debut)\s+music\s+video|'
        r'new\s+(?:short\s+film|documentary\s+film|motion\s+picture|animated\s+short|animation\s+series))\b'
    ),
    'focused-hardware': (
        {'technology','design','music','photography','crafts','fashion'},
        r'\b(?:headphones?|keyboard|earbuds?|charger|camera|bicycle|bike|grinder|desk|speaker|watch|receiver|'
        r'oscilloscope|synthesizer|enclosure|printer|scanner|router|wearable|fitness\s+tracker)\b',
        r'\b(?:(?:automatic|tourbillon|diver\w*|dive|chronograph|skeleton|mechanical|pilot|quartz|wrist|field|moon[ -]phase)\s+watch\w*|'
        r'(?:mechanical|custom|ergonomic|split|one[ -]handed|backlit)\s+(?:computer\s+)?keyboards?|'
        r'(?:sapphire\s+crystal|swiss\s+movement|japanese\s+movement|mechanical\s+movement)\s+(?:timepiece|watch)|'
        r'(?:nut|coffee|espresso)\s+(?:grinder|machine)|'
        r'(?:battery[ -]powered|rechargeable|foldable|folding|electric|cargo|pedal[ -]assist)\s+(?:bicycle|e[ -]bike)|'
        r'(?:bluetooth|wireless|portable)\s+(?:stereo\s+|hi[ -]fi\s+)?(?:earbuds?|speakers?|headphones?|earphones?)|'
        r'(?:glass|tilt[ -]shift|manual[ -]focus)\s+(?:camera|prime|zoom)\s+lens|'
        r'(?:usb[ -]?c|solar|travel|wireless)\s+(?:wall\s+)?(?:charger|battery\s+charger|charging\s+station))\b'
    ),
}
compiled={k:(cs,re.compile(a,re.I),re.compile(b,re.I)) for k,(cs,a,b) in families.items()}
cross_scope = re.compile(r"(?i)\b(?:rollenspiel\w*|gioco\s+di\s+ruolo|jogo\s+de\s+pap[eé]is|"
                        r"terrain\s+maps?|geographic\s+tile|playing\s+field|game\s+world|terrain\s+for\s+gaming|"
                        r"with\s+(?:a|an|our)\s+(?:roleplaying|rulebook|game\s+book|interactive\s+game)|"
                        r"bundle\s+(?:with|of)|news\s+about\s+tabletop|companion\s+(?:game|rpg|rules)|"
                        r"digital\s+cartography|map[ -]?edit\w*|"
                        r"includes\s+(?:rules|a\s+module|maps?|campaigns?))\b")
family_shared = re.compile(r"(?i)\b(?:gaming|dice|miniatures?|card\s+game|board\s+game|"
                           r"playable|playtest\w*|world\s*build\w*|magic\s+items|"
                           r"dungeons?|role[ -]?play\w*|RPG|digital\s+(?:creator|generator))\b")
separate_format = re.compile(r"(?i)\b(?:scenario|campaign\s+mode|adventure|explor\w*|cooperative|"
                              r"role[ -]?play\w*|quickstart|stl|miniature\w*|dice|territor\w*|maps?|"
                              r"editions?\s+bundle)\b")

def screen(c,t,b,u):
    t,b=tidy(t),tidy(b)
    if len(t)<3 or len(b)<30 or not KS.match(u):return
    s=t+' '+b
    if cross_scope.search(s):return
    group=c.split('/')[0]
    for k,(gs,title,evidence) in compiled.items():
        if group not in gs or not (found:=evidence.search(b)):continue
        corroboration=title.search(t)
        if not corroboration:continue
        if k=='tabletop-fixed-mechanic':
            s0=re.sub(r'(?i)\btabletop\s+(?:board\s+|card\s+)?games?\b','',s)
            if regional.search(s0) or separate_format.search(s):continue
        elif regional.search(s) or mixed.search(s) or family_shared.search(s):continue
        return k,[corroboration.group(),found.group()]

def main():
    pending=pending_ids()
    exclude_inflight(pending)
    for n in ('deliverable-pairs','physical-game-accessories'):
        for r in json.loads((root/(n+'-matches.json')).read_text()):
            pending.pop(r[1],None)
    samples, stats, rows = defaultdict(list), defaultdict(Counter), []
    for ident,year,source,c,t,b,u in source_rows(pending):
        stats[year]['dated_rows_examined']+=1
        if d:=screen(c,t,b,u):
            rule,loc=d
            stats[year][rule]+=1
            rows.append([year,ident,rule,source,loc])
            samples[rule].append([sha256(str(ident).encode()).hexdigest()[:10],ident,t,b,c,loc])
    rows.sort()
    (root/'explicit-pitch-matches.json').write_text(json.dumps(rows,ensure_ascii=False))
    (root/'explicit-pitch-summary.json').write_text(json.dumps({'scanned_by_year':stats},ensure_ascii=False))
    (root/'explicit-pitch-audit.json').write_text(json.dumps(
        {rule:sorted(rows)[:50] for rule,rows in samples.items()},ensure_ascii=False))
    print(len(rows),Counter(r[2] for r in rows))
if __name__=='__main__':main()
