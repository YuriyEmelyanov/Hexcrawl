"""Screen saved Game On Tabletop pitches for dates already evidenced as original campaigns."""
from collections import defaultdict, Counter
from pathlib import Path
import gzip, hashlib, json,re
from lxml import html

root=Path('.')
dest=Path(__file__).parent
records={}
for row in json.load(open('gon/parsed.json')):
    if row.get('kind')=='campaign' and row.get('launch_utc'):
        records[int(row['id'])]={'start':row['launch_utc'],'source':row['url'],'title':row['title'],'digest':row.get('sha256')}
for row in json.load(open('hx1615/got/results.json'))['all_original_phase_keys']:
    if row.get('kind')=='campaign' and row.get('start'):
        records[int(row['cf_id'])]={'start':row['start'],'source':row['capture']['url'],'title':row['title'],'digest':row['warc_sha256'],'capture':row['capture']}
lists={}
for file in (root/'gon').glob('ASC-*.json'):
    v=json.loads(file.read_bytes())
    for r in v.get('datas',[]):lists[int(r['id'])]=r
historical={
 179:{'v':'H:include','ref':'agent-work/research/crowdfunding/2026-12-20-161543-gameontabletop-2019-commoncrawl.json','reason':'German localized Forbidden Lands. Public primary phase and keyed regional map confirmed earlier.'},
 194:{'v':'H:include','ref':'agent-work/research/crowdfunding/gameontabletop-2019-123441.json','reason':'Kingmaker Pathfinder regional hex development and exploration campaign, previous verified campaign.'},
}
protected=re.compile(r'(?i)\b(?:jeu[x]?\s+de\s+r[oô]le|jdr|rollenspiel\w*|ttrpg|rpg|rpgs|dungeon\s+master|d\s*&\s*d|pathfinder|role[\s-]*play(?:ing)?\s+game|hex\s*crawl|hex\s*map|carte\s+hexagonal\w*|wilderness\s+explor\w*|system\s+agnostic|supplement\s+for\s+5e|campaign\s+setting|regional\s+map)\b')
product=re.compile(r'(?i)\b(?:jeu\s+de\s+(?:soci[ée]t[ée]|plateau|cartes|figurines)|brettspiel\w*|kartenspiel\w*|board[\s-]*game\w*|card\s+game\w*|tabletop\s+skirmish\w*|trick[\s-]*taking|worker\s+placement|deck\s*build\w*|party\s+game\w*)\b')
hold_existing={291,372}
fields=[]
by=defaultdict(Counter)
for i,r in sorted(records.items()):
    if i in hold_existing:continue
    y=int(r['start'][:4])
    if not 2017<=y<=2026:
        continue
    by[y]['considered_origins']+=1
    v=historical.get(i)
    p=root/'gon'/f'card-{i}.html'
    if not v:
        raw=p.read_bytes() if p.exists() else b''
        d=html.fromstring(raw) if raw else None
        short=""
        if d is not None:
            short=d.xpath("string(//meta[@property='og:description']/@content)") or d.xpath("string(//meta[@name='description']/@content)")
        baseline=lists.get(i,{}).get('baseline') or ''
        texts=[z.strip() for z in (short,baseline) if len(z.strip())>=18]
        if d is not None:
            story=" ".join(d.xpath("//div[@id='project-story']//text()"))
            if len(story)>0 and protected.search(story):
                texts.append(protected.search(story)[0])
        txt=r['title']+' '+' '.join(texts)
        m=product.search(' '.join(texts))
        if protected.search(txt):
            v={'v':'U:possible_rpg_hex_or_mixed'}
        elif m:
            v={'v':'E:board_or_card_project','reason':m.group(0),'pitch_locator':'native og:description or catalogue baseline field','native_card_sha256':hashlib.sha256(raw).hexdigest() if raw else None}
        else:
            v={'v':'U:no_affirmative_type_evidence'}
    by[y][v['v']]+=1
    fields.append({'id':i,**r,**v})
j={'by_year':by,'native_launches':len(fields),'reviewed':sum(not r['v'].startswith('U:') for r in fields),
   'historical_carried':sum(r['v'].startswith('H:') for r in fields),'new_reviewed':sum(r['v'].startswith('E:') for r in fields),'prior_reviewed_skipped':sorted(hold_existing)}
p=dest/'gameon-cf.jsonl.gz'
with p.open('wb') as out,gzip.GzipFile(fileobj=out,filename='',mode='wb',mtime=0) as writer:
    for row in fields:writer.write(json.dumps(row,ensure_ascii=False,separators=(',',':')).encode()+b'\n')
j['ledger_sha256']=hashlib.sha256(p.read_bytes()).hexdigest()
(dest/'gameon-cf-summary.json').write_text(json.dumps(j,ensure_ascii=False,indent=2))
(dest/'gameon-cf-samples.json').write_text(json.dumps([r for r in fields if not r['v'].startswith('U:')],ensure_ascii=False))
print(j)
