"""Read full saved Game On Tabletop pitches for still pending original campaigns."""
from collections import Counter, defaultdict
from pathlib import Path
import gzip
import hashlib
import json
import re
from lxml import html

root = Path(__file__).parent
pending = {}
protected = re.compile(
    r'(?i)\b(?:jeu[x]?\s+de\s+r[oô]le|jdr|rollenspiel\w*|ttrpg|rpg|rpgs|dungeon\s+master|d\s*&\s*d|'
    r'pathfinder|role[\s-]*play(?:ing)?\s+games?|hex\s*crawl|hex\s*map|carte\s+hexagonal\w*|'
    r'wilderness\s+explor\w*|system\s+agnostic|supplement\s+for\s+5e|campaign\s+setting|regional\s+map|'
    r'mené[e]?\s+par\s+un\s+meneur|livre\s+de\s+règles\s+et\s+scénarios)\b'
)
board = re.compile(
    r"(?i)\b(?:jeux?\s+de\s+(?:soci[ée]t[ée]|plateau|cartes|figurines)|brettspiel\w*|kartenspiel\w*|"
    r"board[\s-]*game\w*|card\s+game\w*|tabletop\s+skirmish\w*)\b"
)
board_play = re.compile(
    r"(?i)\b(?:points?\s+de\s+victoire|défauss\w*|(?:draf[t]|drafting)|deck\s*build\w*|"
    r"tuiles?|jokers?|deck|choisit\s+une\s+carte|pioche(?:r|z|nt)?|plateau\s+(?:de\s+jeu|central)|"
    r"victoire\s+en\s+fin\s+de\s+partie|markers?|meeples?\b|first\s+player\s+to|victory\s+points|"
    r"siegpunkte|spielfiguren|spielbrett|spielsteine|karten\s+ziehen|hand\s+of\s+cards|discard\s+pile|"
    r"jeu\s+de\s+pli|pli\s+remporté|prochain\s+tour\s+de\s+jeu)\b"
)
mixed = re.compile(
    r"(?i)\b(?:hex(?:es|es?ag(?:on|one)\w*)|sandbox|overland|world\s*build\w*|"
    r"campagne\s+(?:de\s+jeu|narrative)|guide\s+de\s+voyage|carte\s+du\s+monde|"
    r"carte\s+de\s+la\s+région|adventure\s+book|character\s+sheet|fiche\s+de\s+personnage)\b"
)
for line in gzip.open(root/'gameon-cf.jsonl.gz','rt'):
    row = json.loads(line)
    if row['v'].startswith('U:'):
        pending[row['id']] = row
specific = {
    185: ('hexagonal cards have cave-plan fragments on the back of this distinct 2019 product',
          'morceaux de plan de caverne'),
    236: ('prepared local site maps of villages, ruins and locations with scenario ideas',
          'Hand gestaltete Karten'),
    259: ('licensed leather wallet to store game books', 'real leather document wallet'),
    264: ('adjustable tabletop GM screen and printed panels', 'écran modulable'),
    299: ('modular 3D dungeon and town scenery for a battlemat', 'battlemat'),
    317: ('bestiary of stat blocks converted to Starfinder', 'collection of more than 200'),
}

candidates, rows = [], []
summary = defaultdict(Counter)
for ident, prior in sorted(pending.items()):
    path = Path(f'gon/card-{ident}.html')
    year = prior['start'][:4]
    summary[year]['still_open_before_pass'] += 1
    if not path.exists():
        continue
    raw = path.read_bytes()
    doc = html.fromstring(raw.decode('utf-8','replace'))
    story = doc.find('.//*[@id="item-project"]')
    if story is None:
        continue
    text = ' '.join(' '.join(story.itertext()).split())
    if len(text)<200:
        continue
    summary[year]['full_native_pitch'] += 1
    if ident in specific:
        reason, anchor = specific[ident]
        offset = text.casefold().find(anchor.casefold())
        assert offset >= 0,(ident,anchor)
        rows.append({'platform':'Game On Tabletop','native_id':ident,'launch_utc':prior['start'],
                     'project_url':prior['source'],'native_html_sha256':hashlib.sha256(raw).hexdigest(),
                     'rule':reason,'text_locator':['item-project creator publication',anchor,offset],
                     'verdict':'excluded'})
        summary[year]['new_reviewed'] += 1
        continue
    product, operative = board.search(text), board_play.search(text)
    if protected.search(prior['title']+' '+text) or mixed.search(prior['title']+' '+text):
        candidates.append([ident,year,prior['title'],(protected.search(text) or mixed.search(text)).group() if protected.search(text) or mixed.search(text) else 'title only'])
        continue
    if not product or not operative:
        continue
    evidence = {'platform':'Game On Tabletop','native_id':ident,'launch_utc':prior['start'],
      'project_url':prior['source'],'native_html_sha256':hashlib.sha256(raw).hexdigest(),
      'rule':'explicit board/card/skirmish product and an operative physical-game mechanism',
      'product_locator':[product.group(),product.start()],'mechanic_locator':[operative.group(),operative.start()],
      'text_locator':'item-project creator publication','verdict':'excluded'}
    rows.append(evidence)
    summary[year]['new_reviewed'] += 1
    print(ident,year,prior['title'],product.group(),operative.group())
raw = (root/'archipelia-cf119.html').read_bytes()
doc = html.fromstring(raw.decode('utf-8','replace'))
assert doc.xpath('//*[@id="start-time"]/@data-time-utc0') == ['2018|09|09|06|00']
story = ' '.join(' '.join(doc.find('.//*[@id="item-project"]').itertext()).split())
anchor = 'morceaux de cartes marines au dos'
assert anchor in story
body = ' '.join(' '.join(doc.xpath('//body//text()')).split())
assert 'Project cancelled' in body
rows.append({'platform':'Game On Tabletop','native_id':119,'launch_utc':'2018-09-09T06:00:00Z',
  'project_url':'https://www.gameontabletop.com/cf119/archipelia-un-jeu-de-role-pirate-et-poetique.html?langue=en',
  'native_html_sha256':hashlib.sha256(raw).hexdigest(),
  'text_locator':['item-project creator publication',anchor,story.index(anchor)],
  'name':'Archipélia','product_type':'standalone game','verdict':'included','campaign_outcome':'canceled',
  'rule':'Assemble a marine game map from the hex card reverses, then discover unmapped territories in the standalone nautical RPG. Exact sea travel mechanics pending.',
  'later_distinct_campaign_not_same_rules':185,'current_page_public_backer_zero_not_used_as_historical_metric':True})
summary['2018']['new_reviewed'] += 1
data = {'years':summary,'new_reviewed':len(rows),'mixed_or_protected_candidate_identifiers':candidates}
(root/'gameon-story-summary.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
(root/'gameon-story-results.json.gz').write_bytes(gzip.compress(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
print(json.dumps(data,ensure_ascii=False))
