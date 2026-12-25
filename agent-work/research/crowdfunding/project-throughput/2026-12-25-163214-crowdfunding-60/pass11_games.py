"""Standard card products, named competitive mechanics and dedicated screen mechanics."""
from pass11 import guard, root
from collections import defaultdict, Counter
import re, json, sqlite3
from hashlib import sha256
for prefix in ('pass11','pass11more'):
    for part in ('early','later'):
        for row in map(json.loads,(root/f'{prefix}-{part}.ndjson').open()):
            guard.add(row[0])
guard.update({325725392,1710139926})
guard.update({571075075,1374349239,771811693,569938497,994078122,1080222791,660026711,649953527})  # Hold ambiguous or mixed-format offers from validation.
positive=[
('conventional card production',r'\b(?:USPCC|United States Playing Card Company|Cartamundi|Bicycle stock|linen finish|air cushion finish|tuck box|foil tuck|casino stock|cardistry|poker nights?|standard card faces?|52[- ]card|custom court cards?|standard suits?|custom pips|custom aces|nonstandard jokers?|two jokers|2 jokers|custom jokers?|SCC finish)\b',r'\b(?:playing cards?|poker|court cards?|aces and jokers|52[- ]card|custom deck of cards)\b'),
('competitive card game with specified action',r'\b(?:collecting sets of|first (?:person|player) to (?:collect|discard|match|reach|lose)|guessing (?:who|what|words?|songs?|quotes?)|discard (?:all|your hand|three cards)|shed (?:your|their) cards|spell (?:the |new )?words|cooperat\w* to score|score the most points|collect the most points|collect and trade property|stump your friends with questions|convert (?:resources|money) into points)\b',r'\b(?:card game|board game|party game|word game|table game|trivia game)\b'),
('named arcade or sport screen game',r'\b(?:rhythm game|dance game|pinball|racing simulator|sim[ -]racing|kart racing|sports simulation|racing game|car racing|flight simulation|flight simulator|driving simulator|shmup|bullet hell|precision platformer|platform game|arcade shooter|vertical scrolling shooter|side[- ]scroller|retro[- ]style shooter|sudoku|solitaire|word search|crossword|brick breaker|first[- ]person parkour|3d platforming|real[- ]time physics)\b',r'\b(?:windows|android|ios|xbox|steam|playstation|nintendo|dreamcast|mobile game|pc game|arcade game|video game|console|controller|screen|keyboard|web browser|itch\.io)\b'),
('named collectible card game accessory',r'\b(?:commander format|battle decks?|planeswalkers?|deck sleeves?|limited format|standard format|mtg cards?|mana symbols?|energy cards?|pokedex|break pokemon|playmat|mtg tokens?|magic tokens?)\b',r'\b(?:magic:\s*the gathering|magic the gathering|pokemon tcg|pokémon tcg|yugioh|yu[- ]gi[- ]oh|flesh and blood tcg)\b'),
]
rules=[(k,re.compile(a,re.I),re.compile(b,re.I)) for k,a,b in positive]
hold=re.compile(r'\b(?:adventure|playable\s+characters|d\s*&\s*d|dnd|world[ -]?building|campaign|maps?|hexcrawl|hex\w*|dungeon\w*|ttrpg|rpg\w*|role[ -]?play\w*|sandbox|overworld|explor\w*|terrain|storytelling|narrative|miniatures?|system[- ]agnostic|spell slots?|saving throws?|bestiary|quest\w*|settings?|pathfinder|game masters?|d20|roll20|foundry vtt|geographic|cartograph\w*|pen and paper|lore|fantasy|zine|printable map|expedition|ccg and rpg)\b|六角格|テーブルトーク',re.I)
def main():
    matches,held=defaultdict(list),set()
    with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
        for i,ar,ix,day,t,p,c in db.execute('select * from witness'):
            if i in guard: continue
            txt=t+' '+p
            if hold.search(txt):
                held.add(i);continue
            if len(p.split())<6 or t.casefold().strip()==p.casefold().strip():continue
            for tag,a,b in rules:
                m=a.search(p)
                n=b.search(p) or b.search(t)
                if m and n and m.group().casefold()!=n.group().casefold():
                    matches[i].append((ar,ix,day,t,p,c,tag,m.group()+' | '+n.group()))
                    break
        parts,audit=defaultdict(list),defaultdict(list)
        for i,date,url,src,index,protected in db.execute('select * from project order by utc,id'):
            if i in held or i not in matches:continue
            ar,ix,day,t,p,c,tag,proof=matches[i][0]
            key='early' if date[:4]<='2018' else 'later'
            parts[key].append([i,date,ar,ix,url,day,t,c,tag,proof,src,index])
            audit[tag].append([sha256(str(i).encode()).hexdigest()[:14],i,t,proof,p])
    for key,rows in parts.items():
        (root/('pass11games-'+key+'.ndjson')).write_text(''.join(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n' for row in rows))
    (root/'pass11games-audit.json').write_text(json.dumps({tag:sorted(rows)[:30] for tag,rows in audit.items()},ensure_ascii=False))
    print({name:len(rows) for name,rows in parts.items()},{tag:len(rows) for tag,rows in audit.items()})
if __name__=='__main__':main()
