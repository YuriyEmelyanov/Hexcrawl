"""One decision per original Gamefound launch using the saved native archive cards."""
import gzip,json,re,hashlib
from pathlib import Path
from collections import Counter, defaultdict

ROOT=Path('.')
DEST=Path(__file__).parent
b=json.load(open('hx1615/gf/baseline.json'))
y23=json.load(open('hx1521/gf23/reconciled.json'))['campaigns']
population={}
for cohort in b.values():
    for a in cohort:population[a['project_id']]=(a['started_at_utc'],a['title'],a['archive_url'])
for a in y23:
    t=a['project']
    population[t['projectID']]=(t['campaignStart'],t['name'],a['source'])

cards=defaultdict(list)
def accept(data):
    q=data.get('project')
    if not isinstance(q,dict):return
    i=q.get('projectID')
    if i not in population:return
    if q.get('originalType')!=1 or q.get('campaignStart')!=population[i][0]:return
    if not data.get('source') or not data.get('sha256'):return
    cards[i].append({'descr':q.get('shortDescription') or '', 'title':q.get('name') or data.get('title') or '', 'ref':data['source'], 'hash':data['sha256']})
sources=['gfarchive/reconciled.json','hx1521/gf23/reconciled.json']
for filename in sources:
    for a in json.load(open(filename))['campaigns']:
        accept(a)
for folder in ('hx1430/gf22/cards','hx1521/gf23/cards'):
    for path in (ROOT/folder).glob('*.json'):
        data=json.load(open(path))
        if isinstance(data,dict):accept(data)
        else:
            for a in data:
                if isinstance(a,dict):accept(a)
role=re.compile(r'(?i)\b(?:RPG|TTRPG|role[\s-]*play\w*|dungeons?\s*(?:&|and)\s*dragons?|d\s*&\s*d|pathfinder|campaign\s+setting|hex[\s-]*(?:crawl|map|grid|tiles?|es)|hexcrawl|regional\s+maps?|wilderness\s+explor\w*|sourcebook|game\s+master|sandbox|storytelling\s+system|OSR|5e|d20|rollenspiel|jeu\s+de\s+rôle)\b')
product=re.compile(r'(?i)\b(?:board[\s-]*games?|card\s+games?|board[\s-]*gaming|playing\s+cards?|card\s+decks?|party\s+games?|deck[\s-]*build(?:ing|er)|trading\s+card\s+games?|trick[\s-]*taking|worker\s+placement|tabletop\s+skirmish|co[\s-]*operative\s+game\s+for\s+\d)\b')
access=re.compile(r'(?i)\b(?:board\s*game\s+(?:organizer|insert|table|shelf|storage|transport)|scratch\s+poster|acrylic\s+display\s+case|gaming\s+table|card\s+sleeves|board\s+game\s+playmat|puzzle\s+table)\b')
base_hist={2856:{'verdict':'H:include','ref':'agent-work/research/crowdfunding/2026-12-20-152144-gamefound-2023-original-phases.json','reason':'Mixed Creature Caravan original launch. Creator explicitly offers full Arzium RPG and published Sunshaft Caverns hex material.'}}
base_hist.update({
 862:{'verdict':'H:exclude','ref':'agent-work/research/crowdfunding/gamefound-2022-2026-12-03.json','reason':'This earlier finding excluded the exact Mirza Noctis product as a board game. Original native route /projects/hexploreit/vol4 reconciles the storefront product alias to the original 2021 campaign.'},
 1060:{'verdict':'H:exclude','ref':'agent-work/research/crowdfunding/gamefound-2021-123441.json','reason':'Publisher classifies Lands of Galzyr as a board game; original platform route matches by title and token.'},
 1177:{'verdict':'H:exclude','ref':'agent-work/research/crowdfunding/gamefound-2022-2026-12-03.json','reason':'Creator pitch and published book concern an isolated city, and the saved review establishes an urban project. The cancellation is independent from the eligibility reason.'},
 2011:{'verdict':'H:exclude','ref':'agent-work/research/crowdfunding/gamefound-2022-2026-12-03.json','reason':'Saved evidence verifies a sourcebook designed specifically for urban adventures with urban mapping, same original native campaign route.'}
})

ledger=[]
stats=defaultdict(Counter)
new=0
for i,(date,name,original_ref) in sorted(population.items()):
    ctx=cards.get(i,[])
    y=int(date[:4])
    t=stats[y]
    t['origins']+=1
    item={'native_id':i,'original_start_utc':date,'name':name}
    cat=base_hist.get(i)
    if cat:
        item.update(cat)
    elif not ctx:
        item.update(verdict='U:no_original_body',ref=original_ref)
    elif any(role.search(a['title']+' '+a['descr']) for a in ctx):
        item.update(verdict='U:possible_rpg_hex_or_mixed',ref=ctx[0]['ref'])
    else:
        selected=None
        for a in ctx:
            desc=a['descr']
            if len(desc.strip())<28:continue
            if (m:=product.search(desc)):
                selected=('A:explicit_board_or_card_format',a,m.group(0));break
            if (m:=access.search(desc)):
                selected=('A:accessory_unrelated_to_regional_map',a,m.group(0));break
        if not selected:
            item.update(verdict='U:insufficient_affirmative_format',ref=ctx[0]['ref'])
        else:
            v,a,signal=selected
            item.update(verdict=v,ref=a['ref'],source_sha256=a['hash'],locator='native embedded project.shortDescription',affirmative_signal=signal)
            new+=1
    v=item['verdict']
    t[v]+=1
    ledger.append(item)
summary={'by_year':stats,'native_launches':len(population),'native_short_description_records':len(cards),
         'new_reviewed':new,'historical_carried':len(base_hist),'reviewed':new+len(base_hist),'pending':len(population)-new-len(base_hist),
         'excluded_non_origins':'Already excluded by launch control and not treated as original campaign decisions (e.g. imported pledge managers).'}
path=DEST/'gamefound-2021-23.jsonl.gz'
with path.open('wb') as out,gzip.GzipFile(fileobj=out,filename='',mode='wb',mtime=0) as writer:
    for z in ledger:
        writer.write(json.dumps(z,ensure_ascii=False,separators=(',',':')).encode()+b'\n')
summary['ledger_sha256']=hashlib.sha256(path.read_bytes()).hexdigest()
(DEST/'gamefound-2021-23-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
(DEST/'gamefound-2021-23-ledger.json').write_text(json.dumps(ledger,ensure_ascii=False))
print(summary)
