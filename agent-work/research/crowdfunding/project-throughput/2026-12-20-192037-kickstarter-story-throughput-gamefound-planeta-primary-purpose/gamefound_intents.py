"""Resolve explicit stand-alone formats among pending Gamefound native original starts."""
from collections import Counter,defaultdict
from hashlib import sha256
from pathlib import Path
import gzip,json,re
from explicit_media import core_guard,other_game_guard

root=Path(__file__).parent
before=root.parent/'hx1725'
prev={s['native_id']:s for s in json.loads((before/'gamefound-2021-23-ledger.json').read_text())}
sources=[Path('gfarchive/reconciled.json'),Path('hx1521/gf23/reconciled.json')]
raw=defaultdict(list)
for path in sources:
 for q in json.loads(path.read_text())['campaigns']:
  raw[q['project']['projectID']].append(q)
for loc in ('hx1430/gf22/cards','hx1521/gf23/cards'):
 for path in Path(loc).glob('*.json'):
  q=json.loads(path.read_text())
  for d in (q if isinstance(q,list) else [q]):
   if isinstance(d,dict) and isinstance(d.get('project'),dict):raw[d['project']['projectID']].append(d)
rules={
 'card-drafting':r'trick[- ]taking|cards?\s+(?:from|into)\s+(?:your\s+|the\s+)?(?:hand|discard\s+pile|draw\s+pile)|(?:draft|discard|draw)\s+(?:your\s+|the\s+)?hand|'
  r'reveal\s+(?:your\s+|the\s+)?(?:next\s+|last\s+|remaining\s+)?cards?|piochez\s+(?:les\s+|deux\s+|une\s+)?cartes?',
 'standalone-competitive-puzzle-mechanic':r'first\s+(?:player|person)\s+to\s+(?:score|complete|discard|fill|cover)\s+(?:the|your|their|all|\d)|'
  r'real[- ]time\s+deduction\s+(?:for|game)|social\s+deduction\s+(?:for|with)\s+\d+|\d+[-– ]\d+\s+players\s+(?:choose|compete|bid|roll)',
 'standalone-board-mechanic':r'abstract\s+strategy\s+(?:game|puzzle)|worker[- ]placement|compete\s+for\s+(?:the\s+)?(?:highest\s+score|most\s+points|most\s+victory\s+points)|'
  r'place\s+(?:your|their)\s+workers|trivia|guess\s+(?:the\s+|your\s+)?(?:secret\s+)?(?:word|movie|song|picture)',
 'physical-storage-item':r'(?:custom|handmade|magnetic|premium)\s+(?:card\s+|component\s+|deck\s+)?(?:organizers?|storage\s+boxes?|inserts?)\s+for|'
  r'(?:wall-mounted|wooden|portable)\s+(?:display\s+case|dice\s+tray|board\s+game\s+table)',
}
patterns={k:re.compile(r'(?i)\b(?:'+rx+r')\b') for k,rx in rules.items()}
secondary=re.compile(r'(?i)\b(?:expansion|new\s+region|explor\w*|party\s+travel|scenarios?|territor\w*|campaigns?|points\s+of\s+interest|'
 r'fantasy\s+role|spell\s+casting\s+system|GM\s+screen)\b')
reserve={2856,820,862,1060,1177,2011}
by=defaultdict(Counter)
out=[]
for i,s in sorted(prev.items()):
 if i in reserve or not s['verdict'].startswith('U:'):continue
 y=int(s['original_start_utc'][:4]);by[y]['pending_before']+=1
 cards=[]
 for o in raw.get(i,[]):
  r=o['project']; b=(r.get('shortDescription') or '').strip()
  if r.get('originalType')!=1 or r.get('campaignStart')!=s['original_start_utc'] or not o.get('sha256') or not o.get('source') or len(b)<30:continue
  cards.append((b,o))
 if not cards:continue
 combined=s['name']+' '+' '.join(text for text,_ in cards)
 # "Board game" and "card game" are expected and not a sufficient decision.
 safe_other=re.sub(r'(?i)\b(?:tabletop\s+board\s+game|board\s+game|card\s+game|dice|miniatures)\b',' ',combined)
 if core_guard.search(safe_other) or other_game_guard.search(safe_other) or secondary.search(combined):continue
 by[y]['sufficient_primary_pitches']+=1
 for b,o in cards:
  evidence=next(((key,p.search(b).group()) for key,p in patterns.items() if p.search(b)),None)
  if not evidence:continue
  key,observed=evidence
  out.append({'native_id':i,'platform':'Gamefound','year':y,'start_utc':s['original_start_utc'],'decision':'excluded','rule':key,
       'evidence':observed,'ref':o['source'],'page_sha256':o['sha256'],'locator':'native project.shortDescription and original campaignStart',
       'previous_status':s['verdict']})
  by[y][key]+=1
  break
p=root/'gamefound-intents-ledger.json.gz'
p.write_bytes(gzip.compress(json.dumps(out,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
summary={'by_year':by,'delta':len(out),'exact_unique_ids':len({r['native_id'] for r in out}),'ledger_sha256':sha256(p.read_bytes()).hexdigest()}
assert summary['exact_unique_ids']==summary['delta']
(root/'gamefound-intents-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
print(summary)
