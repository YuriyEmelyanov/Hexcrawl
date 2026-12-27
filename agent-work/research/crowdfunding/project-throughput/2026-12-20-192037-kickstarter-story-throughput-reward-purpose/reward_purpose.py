"""Use matching funded reward purpose and campaign intent for adverse-scope decisions."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import gzip,json,re,sqlite3
from explicit import screen as concrete_delivery
from explicit_media import screen as concrete_medium,core_guard,other_game_guard
from explicit_catalog import screen as clear_use
from pending import pending_ids
from review import KS,tidy

root=Path(__file__).parent
pending=pending_ids()
for name in ('explicit-matches.json','item-matches.json','game-matches.json','hex-all.json','media-matches.json','catalog-matches.json'):
 for row in json.loads((root/name).read_text()):
  pending.pop(row['id'] if isinstance(row,dict) else row[1],None)
with gzip.open(root/'recent-plan.json.gz','rt') as stream:
 for row in json.load(stream)['jobs']:pending.pop(row[0],None)

delivery=re.compile(
 r"(?i)\b(?:digital\s+(?:copy|download)|physical\s+copy|signed\s+copy|(?:a|one|your|the)\s+copy\s+of|"
 r"you\s+(?:will\s+receive|receive|will\s+get|get)|CD\s+copy|tickets?\s+to\s+(?:the|our)|"
 r"early\s+bird\s+(?:offer|price|edition)|includes?\s+(?:one|two|a\s+copy|an?\s+signed))\b"
)
generic=set(
  'the and your that this about how from with kickstarter campaign project cancelled canceled support adventure love first new fund funding limited edition watch photography video film photography cloud print record book album dvd music together help volume part studio 2020 world'.split())
def named(t):
  return {x for x in re.findall(r'[^\W\d_]{4,}',t.casefold()) if x not in generic}
purpose_base=re.compile(
 r"(?i)\b(?:book|poem\w*|film|song\w*|music\w*|dance|performance|comic\w*|cameras?|play\s+about|"
 r"release|photogr\w*|roast\w*|wedding|publishing|record\w*|electronics|food|cooking|baking|"
 r"speaker|earbud\w*|USB|wireless|wrist|backdrop|fashion|accessories|clothing|craft\w*|"
 r"artist|wearable|fashion\s+collection|film\s+festival|screening|exhibition|painting|"
 r"handmade|manufacturing|print\w*|vendor|goods|manufactur\w*|prototype|retail|motor\w*|"
 r"fabric|engrav\w*|palette|skin|recipe)\b"
)
ancillary=re.compile(
 r"(?i)\b(?:gift\s+for\s+[$£€]|all\s+previous\s+rewards|as\s+a\s+gift|bonus\s+(?:comic|film|photobook|book|print)|"
 r"bonus\s+(?:video|music|animation|soundtrack)|poster\s+of|bundled\s+with\s+several\s+projects)\b"
)
same_family={
 'scene-production': r'music\s+video|documentar|film|animation',
 'screen-production': r'music\s+video|documentar|film|animation|short\s+movie|television|tv\s+pilot',
 'film-production': r'documentar|film|animation|short\s+movie',
 'archived-photo-publishing': r'photo\w*|portraits?',
 'photo-as-publication': r'photo\w*|portraits?',
 'standalone-personal-product': r'cosmetic\w*|leather\s+belt|bath\s+bombs?|skincare|cutting\s+boards?|pens?|lip\s+balms?|jewell?ery|pillow|nail\s+polish|handbags?',
 'clothing-fashion-show': r'fashion|clothes|wear|collection',
 'sequential-art-print': r'comics?|graphic\s+novel|issue\s+(?:of|\d+)|webtoon',
 'news-in-medium': r'news|radio|podcast',
 'standalone-physical-product': r'handmade|handcrafted',
 'single-medium-craft': r'card|pin|charm|keychain|sticker',
 'explicit-single-book-format': r'coloring\s+book|colouring\s+book|recipe|cook[\s-]*book|poems?',
}
same_family={k:re.compile(v,re.I) for k,v in same_family.items()}

def main():
 scanned=defaultdict(Counter)
 out=[]
 audit=defaultdict(list)
 with sqlite3.connect('file:hx1430/rep/public-kickstarter.db?mode=ro&immutable=1',uri=True) as db:
  cats=dict(db.execute('select id,slug from category'))
  reward=db.cursor()
  for i,ts,title,blurb,catid,url in db.execute('select id,launched_at,name,blurb,category_id,url_project from project'):
   if i not in pending or not ts:continue
   y=pending[i]
   if datetime.fromtimestamp(ts,timezone.utc).year!=y:continue
   scanned[y]['eligible_native_ids']+=1
   cat=cats.get(catid) or ''
   title,blurb=tidy(title),tidy(blurb)
   base=title+' '+blurb
   if len(title)<8 or len(blurb)<20 or not KS.match(url or '') or not purpose_base.search(base):continue
   if core_guard.search(base) or other_game_guard.search(base):continue
   labels=named(title)
   if not labels:continue
   rewards=list(reward.execute('select id,title,title_for_backing_tier,description from reward where project_id=?',(i,)))
   text=[(rid,tidy(' '.join(tidy(x) for x in rs))) for rid,*rs in rewards]
   if not text or any(core_guard.search(v) or other_game_guard.search(v) for _,v in text):continue
   scanned[y]['coherent_rewards_available']+=1
   for rid,desc in text:
    if len(desc)<25 or not delivery.search(desc) or ancillary.search(desc):continue
    tokens=named(desc)&labels
    if len(tokens)<2 and not any(len(t)>=7 for t in tokens):continue
    chosen=concrete_delivery(cat,title,desc,url) or concrete_medium(cat,title,desc,url) or clear_use(cat,title,desc,url)
    if not chosen:continue
    typ,phrase,source_position=chosen
    anchor=same_family.get(typ)
    if anchor and not anchor.search(base):continue
    out.append([y,i,typ,rid,source_position])
    scanned[y][typ]+=1
    audit[typ].append([sha256(str(i).encode()).hexdigest()[:10],i,title,blurb,phrase,desc[:220],cat])
    break
 out.sort()
 (root/'reward-purpose-matches.json').write_text(json.dumps(out))
 (root/'reward-purpose-audit.json').write_text(json.dumps({tag:sorted(s)[:22] for tag,s in audit.items()},ensure_ascii=False))
 (root/'reward-purpose-summary.json').write_text(json.dumps({'scanned_by_year':scanned,'candidates_by_rule':Counter(a[2] for a in out)}))
 print(len(out),Counter(a[2] for a in out))
if __name__=='__main__':main()
