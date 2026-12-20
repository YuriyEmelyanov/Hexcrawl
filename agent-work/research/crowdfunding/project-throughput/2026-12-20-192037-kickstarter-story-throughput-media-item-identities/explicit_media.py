"""Use unambiguous product nouns from original blurbs and hold mixed campaign offerings."""
from collections import Counter,defaultdict
from hashlib import sha256
from pathlib import Path
import gzip,json,re
from pending import pending_ids,source_rows
from review import KS,tidy

root=Path(__file__).parent
families={
 'screen-production': ({'film & video','comics','art','journalism','dance','music'},
   r'music\s+video(?:s)?|documentary\s+(?:film|series|short)|(?:television|tv|sitcom|animation|cartoon)\s+(?:pilot|series)|(?:animated\s+(?:series|short|pilot|cartoon|movie)|comedy\s+(?:series|special|pilot|short film)|(?:drama|comedy)\s+web[\s-]*series)|short\s+(?:thriller|drama|movie|film)|animated\s+(?:show|feature)|(?:stop[- ]motion|claymation)\s+(?:film|short|series)|(?:silent|super\s*8|feature[- ]length|16\s*mm|35\s*mm)\s+(?:short\s+)?(?:film|movie)'),
 'physical-watch': ({'design','fashion','technology'},
   r'(?:automatic|skeleton|mechanical|divers?|dive|chronograph|dress|military|pilot|tourbillon|quartz|wrist|field|moon[ -]phase)\s+watch(?:es)?|watch\s+with\s+(?:an?\s+)?(?:swiss|japanese|automatic|mechanical|quartz)\s+movement'),
 'standalone-personal-product': ({'design','fashion','technology','crafts','art'},
   r'(?:boxer\s+briefs|men[’\x27]s\s+underwear|nail\s+polish|nail\s+wraps?|swim\s+shorts|barefoot\s+sneakers?|leather\s+(?:watch\s+strap|belt|purse)\w*|toothpaste\s+tablets?|toiletry\s+bags?|home\s+fragrance\s+diffusers?|stoneware\s+(?:mugs?|bowls?)|solid\s+wood\s+(?:cutting|chopping)\s+boards?|wooden\s+fountain\s+pens?|ballpoint\s+pens?|fountain\s+pen\s+ink|mechanical\s+pencils?|natural\s+beard\s+oil|goat[’\x27]?s?\s+milk\s+soap|bath\s+bombs?|lip\s+balms?|bath\s+salts?|travel\s+(?:neck\s+)?pillows?|gluten[- ]free\s+dog\s+treats?)'),
 'clothing-fashion-show': ({'fashion','design','art'},
   r'(?:our|my|a)\s+(?:(?:first|new|annual|upcoming|own|original)\s+){0,3}(?:fashion\s+(?:collection|show)|(?:streetwear|swimwear|activewear|sportswear|menswear|womenswear)\s+(?:line|label|collection)|bridal\s+(?:wear|collection))|(?:new\s+york|london|paris|charleston|milano|vancouver)\s+fashion\s+week'),
 'explicit-edible-product': ({'food','crafts'},
   r'(?:beef\s+jerky|extra\s+virgin\s+olive\s+oil|cold[- ]pressed\s+(?:fruit\s+)?juices?|sugar[- ]free\s+hot\s+sauces?|vegan\s+cupcakes?|gluten[- ]free\s+(?:bread|noodles?|pasta|cookies?|cakes?)|gourmet\s+popcorn|handmade\s+(?:jams?|marshmallows?|confectionery|chocolates?)|nut[- ]free\s+protein\s+bars?|craft\s+hot\s+sauce|homemade\s+ice\s+cream|freshly\s+roasted\s+coffee|shaved\s+ice\s+(?:dessert|stand|shop|cart)|all[- ]natural\s+(?:dog|cat)\s+treats?|sports\s+nutrition\s+(?:supplements?|bars?)|cotton\s+candy\s+(?:stand|cart|machine))'),
 'photo-as-publication': ({'photography','publishing','art'},
   r'(?:photo\s+essay|photo\s+books?|photobooks?|photographic\s+(?:exhibition|book|prints?|portraits?)|(?:fine[- ]art|large[- ]format)\s+photography\s+(?:book|exhibition|prints?)|(?:cosplay|pin[- ]?up)\s+calendar)'),
 'sequential-art-print': ({'comics','publishing','art'},
   r'(?:collect(?:ion|ing)?\s+(?:the\s+)?(?:first\s+|past\s+|next\s+|previous\s+)?(?:\d+\s+)?(?:comic\s+strips?|comic\s+issues?)|(?:graphic\s+(?:memoir|novel|novella)|comic\s+book|webcomic|webtoon)\s+(?:about|by|that\s+(?:tells|follows)|(?:collected|in print)|to\s+print|anthology|in\s+which)|(?:an?\s+|the\s+|my\s+|our\s+)?(?:digital\s+|illustrated\s+|hardcover\s+|color\s+|full-color\s+){0,3}(?:graphic\s+(?:novel|novella)|comic\s+book)\s+adaptat\w*|trade\s+paperback\s+(?:collecting|edition|of\s+(?:issues|volumes?|comics?|all\s+issues))|(?:self-contained|full-color|full-colour)\s+(?:comic\s+issue|webcomic))'),
 'specific-prose-or-educational-book': ({'publishing','comics','art','food','photography'},
   r'(?:children[’\x27]s?\s+(?:picture\s+)?(?:book|story)\s+(?:about|for|that|written|following)|(?:board|picture|chapter|story|alphabet|coloring|colouring)\s+book\s+(?:for\s+(?:children|kids|toddlers|babies|beginners)|about\s+\w+)|(?:reprinting|publishing|printing|translat\w*)\s+(?:my|our|the|this|an?)\s+(?:new\s+|first\s+|original\s+|second\s+|children[’\x27]s?\s+)?(?:picture\s+book|historical\s+novel|romance\s+novel|crime\s+novel|urban\s+fantasy\s+novel|nonfiction\s+book|collection\s+of\s+poems)|(?:a|an|the|my|our)\s+(?:psychological\s+thriller|crime\s+novel|literary\s+novel|historical\s+novel|romance\s+novel|fictionalized\s+memoir)\s+(?:about|that\s+follows|where|by)|(?:writing|publish(?:ing)?|print(?:ing)?)\s+(?:a\s+|the\s+|my\s+|our\s+)?(?:storybook|children[’\x27]s?\s+book|book\s+of\s+poetry|bilingual\s+picture\s+book))'),
 'news-in-medium': ({'journalism','publishing','film & video'},
   r'(?:(?:our|my|a|the|an)\s+)?(?:independent|community|local|student|investigative|nonprofit|local\s+independent)\s+(?:newsroom|news\s+site|newspaper|radio\s+station|magazine\s+of\s+politics)|(?:weekly|daily)\s+(?:radio\s+news|local\s+news\s+programme|news\s+newsletter)|(?:sports|football|baseball|political)\s+podcast'),
 'stage-event': ({'theater','dance','music','art'},
   r'(?:stage\s+(?:production|adaptation)|(?:staged\s+reading|one-man\s+show|one-woman\s+show))\s+(?:of|about|called|in)|(?:perform(?:ing)?|producing|touring|premiering|presenting)\s+(?:(?:my|our|a|the|an|new|first|original|latest|full-length|one-act|ballet)\s+){1,6}(?:musical|play|ballet|puppet\s+show)\s+(?:at|in|about|called|written|based)',
 ),
 'accessory-only': ({'games','design','crafts','art','technology','fashion'},
   r'(?:dice\s+(?:tower|tray|jail|vault|pouch|bag|storage|roller|holder|organizer)|(?:tabletop\s+)?gaming\s+(?:table|table\s+protector|chair)|card\s+(?:sleeves?|binders?|storage\s+boxes?)|(?:round|square|oval)\s+miniature\s+bases?)',
 ),
}
rules={k:(cat,re.compile(r'\b(?:'+expr+r')\b',re.I)) for k,(cat,expr) in families.items()}
core_guard=re.compile(r"(?i)\b(?:hex\w*|map(?:s|maker|making|ping|ped)?|cartograph\w*|"
 r"overland|wilderness\s+(?:explor\w*|travel\w*)|sandbox|point\s*crawl\w*|"
 r"world\s*build\w*|setting\s+guide|(?:campaign|adventure)\s+(?:book|setting|module|guide|rules|toolkit|system)|"
 r"tabletop\s+(?:game|simulator|terrain)|rollenspiel\w*|juego[s]?\s+de\s+rol|jeu[x]?\s+de\s+r[oô]le|"
 r"region\w*\s+(?:generator|tile|atlas)|miniature\s+terrain|custom\s+grids?|tool\s+for\s+(?:GMs?|DMs?|game\s+masters?)|"
 r"playtest\w*|session\s+zero|sourcebooks?|roleplaying\s+(?:book|guide|module)|splatbook|"
 r"(?:print\s*and\s*play|roll\s*and\s*write))\b|[гх]екс|ролев\w*")
other_game_guard=re.compile(r"(?i)\b(?:rpg\w*|ttrpg|dnd|d20|5e|d\s*&\s*d|table[ -]top|board[ -]game|card[ -]game|"
 r"role[ -]*play\w*|gaming|dice|miniature\w*|interactive\s+(?:game|book|story)|"
 r"convention\s+for\s+game|pathfinder|shadowdark|m[oö]rk\s*borg|dungeons?\s+and\s+dragons|"
 r"story\s*game|game\s+of\s+thrones)\b")
accessory_guard=re.compile(r"(?i)\b(?:along\s+with|add[ -]on|as\s+a\s+bonus|"
 r"playable|interiors?|board\s+game\s+coverage|raising\s+funds\s+to\s+continue\s+(?:our|the)\s+coverage|comes?\s+with\s+an?\s+(?:game|setting|adventure)|exact\s+rules|regional|terrain|tiles?|"
 r"module|campaign\s+supplement|multifunctional\s+gaming)\b")
accessory_affirm=re.compile(r"(?i)\b(?:heirloom|handmade|hand[ -]crafted|dice\s+tower|dice\s+tray|dice\s+storage|"
 r"wallet|foldable|folding|magnets?|engrave\w*|resin|(?:plastic|wooden|acrylic)\s+(?:tower|tray|holder|box)|"
 r"metal|drawer|rolling\s+surface|compartment|tray\s+to\s+roll)\b")
def screen(c,t,b,u):
 t,b=tidy(t),tidy(b)
 if len(t)<3 or len(b)<20 or not KS.match(u):return
 all_text=t+' '+b
 if core_guard.search(all_text):return
 for kind,(groups,pattern) in rules.items():
   if c.split('/')[0] not in groups:continue
   if kind=='accessory-only':
    if accessory_guard.search(all_text) or not accessory_affirm.search(b):continue
   elif other_game_guard.search(all_text):continue
   found=pattern.search(b)
   if found:
      if kind=='specific-prose-or-educational-book' and 'psychological thriller' in found.group().casefold() and not re.search(r'(?i)\b(?:book|novel|paperback|hardcover)\b',all_text):continue
      return kind,found.group(),found.start()
def main():
 decisions=[]
 audit=defaultdict(list)
 scanned=Counter()
 prior=pending_ids()
 for f in ('explicit-matches.json','item-matches.json','game-matches.json','hex-all.json'):
  for row in json.loads((root/f).read_text()):
   prior.pop(row['id'] if isinstance(row,dict) else row[1],None)
 for ident,y,i,c,t,b,u in source_rows(prior):
  scanned[y]+=1
  if e:=screen(c,t,b,u):
   tag,m,start=e
   decisions.append([y,ident,tag,i,start])
   audit[tag].append([sha256(str(ident).encode()).hexdigest()[:10],ident,t,b,m,c])
 decisions.sort()
 (root/'media-matches.json').write_text(json.dumps(decisions))
 (root/'media-audit.json').write_text(json.dumps({tag:sorted(s)[:22] for tag,s in audit.items()},ensure_ascii=False))
 (root/'media-summary.json').write_text(json.dumps({'scanned_by_year':scanned,'candidates_by_rule':Counter(a[2] for a in decisions)}))
 print(len(decisions),Counter(a[2] for a in decisions))
if __name__=='__main__':main()
