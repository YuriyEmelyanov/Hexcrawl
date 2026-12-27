"""Resolve exact native rows only when the creator describes a specific unrelated deliverable."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import gzip
import json
import re
import sys

root=Path(__file__).parent
before=root.parent/'hx1920'
sys.path.insert(0,str(before))
from pending import pending_ids,source_rows
from deliverable_pairs import exclude_inflight,regional
from explicit_media import core_guard,other_game_guard
from review import KS,tidy

def reg(x):return re.compile(x,re.I)
signal=reg(r'\b(?:hex(?:[ -]?(?:crawl|grid|map|tiles?|es))|regional\s+maps?|sandbox|overland|wilderness\s+(?:crawl|exploration)|'
           r'cartograph\w*|maps?|world[ -]?build\w*|terrain|tile(?:s|set)|rulebook\w*|sourcebook|zine|mapmaking|role[ -]?play\w*|'
           r'RPG\w*|d\s*&\s*d|dnd|OSR|TTRPG|[^\W\d_]borg|'
           r'(?:game|dungeon)\s+master|gm|dm|rollenspiel|jeux?\s+de\s+r[oô]le|juego[s]?\s+de\s+rol|'
           r'quest\w*|narrative\s+campaign|adventure\s+(?:game|module|scenario|book)|'
           r'campaign\s+(?:mode|module|setting|exploration|supplement)|miniatures?|'
           r'with\s+(?:an?|our|the)\s+(?:game\s+system|companion|bonus\s+(?:game|adventure))|'
           r'supplement|tactical\s+map|tabletop\s+tools?|game\s+editor)\b|[гх]екс|ролев')
food_drink=reg(r'\b(?:(?:gluten[ -]free|plant[ -]based|organic|artisanal?|small[ -]batch|homemade|'
             r'locally[ -]made|hand[ -]made|vegan|sugar[ -]free|fresh|roasted)\s+(?:'
             r'cocoa|chocolates?|protein\s+bars?|coffee\s+(?:beans?|roast\w*)|bars?|almond\s+butter|ice\s+cream|'
             r'apple\s+cider|dog\s+treats?|cupcakes?|pastry|bread|granola|crackers?|cookies?|pickles?|sauces?|popcorn|kombucha|beer)|'
             r'(?:slow[ -]smoked|traditional\s+smoked)\s+(?:barbe?c[ue]+|pork|brisket)|freshly\s+roasted\s+coffee)\b')
food_anchor=reg(r'\b(?:eat\w*|ingredients|taste\w*|flavou?rs?|bottl\w*|brewery|baked|'
                r'consume|fresh\w*|food\s+(?:business|production|truck|cart)|oven|dessert|'
                r'(?:coffee|wine|beer|olive\s+oil|treats|sauces?|cookies?|brownies?))\b')
visual_medium=reg(r'\b(?:film\s+documentaire|pel[ií]cula\s+documental|'
                  r'(?:(?:independent|indie|debut|student|first|our|new|upcoming|original|short|animated|educational)\s+){1,4}'
                  r'(?:documentary|animated\s+(?:movie|pilot|feature|short|cartoon)|feature\s+film|music\s+video|web\s*series|'
                  r'cortometraje|cortometraggio|court[- ]métrage)|'
                  r'(?:recording|filming|editing|premier\w*|screening|finishing|shooting|directing|producing)\s+'
                  r'(?:(?:my|our|a|an|the|this|first|second|new|original|animated|documentary|feature[ -]length)\s+){1,5}'
                  r'(?:music\s+video|movie|film|web\s*series|documentary|sitcom|short\s+film))\b')
visual_function=reg(r'\b(?:fund\w*|film\w*|video|documentar\w*|post[ -]production|short\s+film|festival|'
                    r'broadcast|screenplay|episod\w*|direct\w*|shoot\w*|animat\w*|releas\w*|premier\w*|'
                    r'crowdfund\w*|produ\w*|budget|record\w*|movie|cortometraje|métrage)\b')
publishing=reg(r'\b(?:novela\s+(?:histórica|de\s+fantas[ií]a|polic[ií]aca)|roman\s+(?:policier|historique|graphique)|'
              r'kindle\s+(?:edition|version)|poetry\s+(?:collection|chapbook|anthology)|'
              r'(?:true[ -]crime|historical|romance|young[ -]adult|literary|detective)\s+'
              r'(?:novels?|fiction|novella|stories)|(?:family|personal|literary|illustrated|travel)\s+memoir|'
              r'(?:photo|photography|colouring|coloring|picture)\s*books?|'
              r'(?:historical|manga|serialized)\s+(?:graphic\s+novel|comic\s+book)|'
              r'(?:children[’\x27]s|adults?[’\x27]?)\s+(?:illustrated\s+)?(?:activity|picture|colou?ring\s+)?books?)\b')
pub_action=reg(r'\b(?:publish\w*|print\w*|paperback|audiobook|hardbacks?|hardcovers?|illustrat\w*|'
                r'authors?|writ(?:e|ing|ten)|copies|pages?|edit\w*|novel\w*|antholog\w*|poems?|new\s+edition)\b')
maker=reg(r'\b(?:enamel\s+(?:lapel\s+)?pins?|vinyl\s+stickers?|acrylic\s+(?:charms?|keychains?)|'
          r'(?:hand[ -]?made|hand[ -]?dyed)\s+yarn|hand[ -]?made\s+(?:ceramics?|candles?|jewellery|jewelry|soaps?)|'
          r'(?:resin|metal|porcelain|ceramic)\s+(?:pendants?|earrings?|bracelets?|necklaces?)|'
          r'(?:wool|cotton|alpaca|linen)\s+(?:scarves|socks|shirts?|gloves?)|'
          r'(?:designer|fashion|cosplay|leather)\s+(?:boots|shoes|gloves|belts|sneakers|swimwear))\b')
maker_aff=reg(r'\b(?:hand[ -]?painted|material|crafted|cloisonn[eé]|pin\s+back|keychain|'
              r'(?:a|an|my|our|the|this)\s+(?:(?:first|new|full)\s+)?(?:set|line|collection|bundle|pack)|'
              r'mak\w*|draw\w*|creat\w*|fund\w*|wool|screen\s*print\w*|print\w*|desig\w*|stitch\w*|'
              r'dye\w*|fabrics?|laid\s+out|siz\w*|length|shipping)\b')
tarot=reg(r'\b(?:tarot|oracle)\s+(?:card\s+)?(?:decks?|cards?)\b')
divination=reg(r'\b(?:divination|tarot\s+readings?|daily\s+readings?|read\s+the\s+cards|'
                r'78[ -]card|major\s+arcana|minor\s+arcana|rider[ -]waite|reading\s+guide|'
                r'fortune[ -]telling|tarot\s+readers?|traditional\s+tarot)\b')
game_shape=reg(r'\b(?:(?:strategy|party|trivia|traditional|family|puzzle|competitive|educational|social|'
               r'tabletop)\s+(?:card|board|party)\s+games?|(?:card|board|word|party|trivia)\s+games?)\b')
mechanic=reg(r'\b(?:competitive\s+trivia|test\s+your\s+knowledge\s+of|fully\s+cooperative\s+deduction|'
             r'word\s+puzzles?|matching\s+(?:sets|pairs|words|colou?rs)|'
             r'guess\w*\s+(?:the|which|your|their|a)\s+(?:celebrities|songs|trivia|definitions|word\w*|'
             r'term\w*|captions?|opponents?[’\x27]?)|'
             r'(?:answer|choos\w*|collect\w*|play\w*|guess\w*)\s+(?:your\s+|the\s+|each\s+|as\s+many\s+){0,3}(?:'
             r'(?:question|word)\s+cards?|trivia\s+questions|matching\s+(?:cards|colou?rs)|songs?\s+from\s+lyrics)|'
             r'worker\s+placement|trick[ -]taking|resource\s+management|set\s+collection|deck[ -]build\w*|'
             r'roll\s+(?:and|&)\s+write|bidding\s+(?:for|on|to\s+get)\s+(?:points|cards?|auctions))\b')
fixed_game=reg(r'\b(?:winner|winning|points|score\w*|rounds?|turns?|cards?|piles?|boards?|competitive|party|trivia)\b')

formats=[
 ('food-or-drink-maker',{'food','crafts','design','publishing'},food_drink,food_anchor),
 ('screen-or-recorded-production',{'film & video','music','art','theater','journalism','dance','comics','publishing'},visual_medium,visual_function),
 ('explicit-book-genre',{'publishing','art','comics','photography','journalism','food'},publishing,pub_action),
 ('specified-physical-craft',{'crafts','fashion','art','design','comics','photography'},maker,maker_aff),
 ('divination-deck',{'art','design','publishing','crafts','games'},tarot,divination),
]
def decide(c,t,b):
    s=t+' '+b
    if signal.search(s) or regional.search(s) or core_guard.search(s):
        return None
    if (g:=game_shape.search(b)) and (m:=mechanic.search(b)) and fixed_game.search(s):
        if not reg(r'\b(?:storytelling|campaign|solo adventure|journey|discover|explor\w*|setting|modular|addon|adventures?|quickstart|dungeons?|roll\s+to\s+travel)\b').search(s):
            return 'explicit-competitive-or-deduction-game',[g.group(),m.group()]
    if other_game_guard.search(s) or reg(r'\b(?:games?|TCG|CCG|playable)\b').search(s):return None
    for name,cats,object_re,fact_re in formats:
        if c.split('/')[0] not in cats:continue
        obj=object_re.search(b)
        fact=fact_re.search(s)
        if obj and fact and (fact.group().lower() not in obj.group().lower() or object_re.search(t)):
            return name,[obj.group(),fact.group()]
    return None

def main():
    pending=pending_ids()
    exclude_inflight(pending)
    for n in ('deliverable-pairs','physical-game-accessories','explicit-pitch','creator-pitch','video-catalog','snapshot-pitches'):
        for r in json.loads((before/(n+'-matches.json')).read_text()):
            pending.pop(r[1],None)
    rows=[]
    samples=defaultdict(list)
    by_year=defaultdict(Counter)
    for native,year,source,c,t,b,u in source_rows(pending):
        by_year[year]['dated_rows_examined']+=1
        t,b=tidy(t),tidy(b)
        if not u or not KS.match(u) or len(t)<3 or len(b)<30:continue
        if d:=decide(c,t,b):
            code,loc=d
            rows.append([year,native,code,source,loc])
            by_year[year][code]+=1
            samples[code].append([sha256(str(native).encode()).hexdigest()[:10],native,t,b,c,loc])
    rows.sort()
    (root/'field-matches.json').write_text(json.dumps(rows,ensure_ascii=False))
    (root/'field-audit.json').write_text(json.dumps({k:sorted(v)[:45] for k,v in samples.items()},ensure_ascii=False))
    (root/'field-statistics.json').write_text(json.dumps({'by_utc_year':by_year,'rules':Counter(x[2] for x in rows)},ensure_ascii=False))
    print(len(rows),Counter(x[2] for x in rows),flush=True)
if __name__=='__main__':main()
