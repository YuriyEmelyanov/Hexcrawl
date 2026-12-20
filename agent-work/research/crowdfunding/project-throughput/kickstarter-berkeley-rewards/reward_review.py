"""Resolve previously pending Berkeley rows only when matching rewards corroborate product type."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import gzip
import json
import re
import sqlite3
import sys
from review import tidy, KS
from extended import RG, evaluate

HERE=Path(__file__).parent
dbpath=Path(sys.argv[1])
pending=set()
for k in sorted(HERE.glob('ks-db-*.tsv.gz')):
    with gzip.open(k,'rt') as f:
        pending.update(int(i) for i,v in (line.rstrip().split('\t') for line in f) if v.startswith('U'))
for pat in ['ks-more-*.tsv.gz','ks-apr2026-*.tsv.gz','ks-late-*.tsv.gz']:
    for k in sorted(HERE.glob(pat)):
        with gzip.open(k,'rt') as f:
            pending.difference_update(int(i) for i,v in (line.rstrip().split('\t') for line in f) if not v.startswith('U'))
same_item = re.compile(r'(?i)\b(?:digital\s+(?:download|copy)|physical\s+copy|signed\s+copy|one\s+copy|a\s+copy|your\s+copy|early\s+bird|you\s+(?:receive|get|will\s+receive|will\s+get)|tickets?\s+to|admission\s+to|(?:CD|DVD|LP|vinyl|album|book)\s+(?:copy|signed)|(?:monthly|annual)\s+subscription|(?:signed|exclusive)\s+(?:CD|DVD|LP|vinyl|album|book))\b')
P = re.compile(r'(?i)\b(?:rpg|game\s+master|board\s+game|card\s+game|game\s+rules|fantasy\s+map|role[\s-]*play|dungeon|wargame|monster\s+manual|creature\s+stats|miniature|dice)\w*')
stats=defaultdict(Counter)
out=defaultdict(dict)
audit=defaultdict(list)
with sqlite3.connect(f'file:{dbpath}?mode=ro&immutable=1',uri=True) as db:
    cats=dict(db.execute('select id,slug from category'))
    rcur=db.cursor()
    for i,ts,t,b,c,u,s in db.execute('select id,launched_at,name,blurb,category_id,url_project,state from project'):
        if i not in pending or not ts:continue
        y=datetime.fromtimestamp(ts,timezone.utc).year
        if not 2010<=y<=2018:continue
        q=stats[y]
        q['pending_source_ids']+=1
        cat=cats.get(c,'') or ''
        if cat.split('/')[0] not in {'film & video','music','food','fashion','design','technology','photography','art','crafts','theater','dance','comics','journalism','publishing'} or not t or not b or not u or not KS.match(u):
            continue
        base=tidy(t)+' '+tidy(b)
        if RG.search(base) or P.search(base):
            continue
        q['eligible_for_reward_context']+=1
        rs=[]
        for rid,title,headline,description in rcur.execute('select id,title,title_for_backing_tier,description from reward where project_id=?',(i,)):
            rs.append((rid,' '.join(tidy(v) for v in (title,headline,description)).strip()))
        if not rs:
            continue
        q['reward_context_nonempty']+=1
        if any(RG.search(v) or P.search(v) for _,v in rs):
            q['protected_rpg_or_game_signal_in_rewards']+=1
            continue
        matched=None
        for ri,r in rs:
            if len(r)<22 or not same_item.search(r):
                continue
            v=evaluate(t,tidy(b)+' '+r,cat,u)
            if not v or v in {'X:specific-device','X:physical-design'}:
                continue
            if len(tidy(b))<12:continue
            matched=(v,ri,r);break
        if matched:
            v,ri,r=matched
            v=v.replace('X:','R:',1)
            out[y][i]=(v,ri)
            q[v]+=1
            audit[v].append((sha256(str(i).encode()).hexdigest()[:10],i,t,b,cat,u,ri,r))
summary={}
for y,c in sorted(stats.items()):
    path=HERE/f'ks-rewards-{y}.tsv.gz'
    with path.open('wb') as outp,gzip.GzipFile(fileobj=outp,filename='',mode='wb',mtime=0) as writer:
        for i,(v,rid) in sorted(out[y].items()):
            writer.write(f'{i}\t{v}\t{rid}\n'.encode())
    summary[y]=dict(c)|{'new_reviewed':len(out[y]),'sha256_gzip':sha256(path.read_bytes()).hexdigest()}
(HERE/'ks-rewards-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
(HERE/'ks-rewards-sample.json').write_text(json.dumps({v:sorted(a)[:18] for v,a in audit.items()},ensure_ascii=False))
print({y:[v['pending_source_ids'],v['new_reviewed']] for y,v in summary.items()})
