"""Use changed creator blurbs across saved Kickstarter snapshots, retaining scope conflicts."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import gzip
import json
import re

from deliverable_pairs import exclude_inflight, screen as pairs
from explicit_pitch import screen as affirmative_title
from explicit_media import screen as media
from explicit_catalog import screen as catalog
from explicit import screen as purpose
from game_formats import screen as games
from physical_game_accessories import screen as physical_product
from extended import RG
from pending import pending_ids
from recent_plan import pathkey
from review import KS, tidy

root=Path(__file__).parent
before=root.parent/'hx1725'
conflict=re.compile(
 r"(?i)\b(?:hex(?:[ -]?(?:crawl|map|grid|tiles?|es))|regional\s+maps?|"
 r"territor\w*\s+(?:generation|tiles?|maps?)|wilderness\s+(?:rules|exploration)|"
 r"table[ -]top\s+(?:rpg|game|role[ -]?play\w*)|role[ -]?play\w*\s+(?:game|setting|module)|"
 r"map\s+mak\w*|map\s+editor|adventure\s+(?:module|sourcebook|zine|map)|"
 r"campaign\s+(?:rules|setting|sourcebook|rpg|module)|overland\s+(?:travel|map)|"
 r"map\s+generator|sourcebook|D\s*&\s*D|shadowdark|m[oö]rk\s*borg|ttrpg|dnd)\b")
explicit_cap=re.compile(r'(?i)\b(?:alone|solely|only|entirely|all\s+physical\s+products)\b')
annual=defaultdict(Counter)
policy=[('explicit-purpose',purpose),('field-and-title',affirmative_title),('media-or-collectible',media),
        ('paired-funding-output',pairs),('specific-household-or-media',catalog),('physical-accessory',physical_product),
        ('clear-game-format',games)]
def screening(c,t,b,u):
    for sub, fn in policy:
        if e:=fn(c,t,b,u):
            p=e[1]
            return sub+':'+e[0],p if isinstance(p,list) else [p]
def main():
    pending=pending_ids()
    exclude_inflight(pending)
    for n in ('deliverable-pairs','physical-game-accessories','explicit-pitch','creator-pitch','video-catalog'):
        pth=root/(n+'-matches.json')
        if not pth.exists():continue
        for r in json.loads(pth.read_text()):
            pending.pop(r[1],None)
    stop=datetime(2026,12,4,tzinfo=timezone.utc)
    chosen={}
    evidence={}
    held=set()
    examined=defaultdict(set)
    status=Counter()
    for path in sorted(before.glob('web-*.json.gz')):
        with gzip.open(path,'rt') as f:
            for n,line in enumerate(f,1):
                obj=json.loads(line)
                obj=obj.get('data',obj)
                for q in obj.get('projects',[obj]):
                    try: ident,ts=int(q['id']),int(q['launched_at'])
                    except (ValueError,TypeError,KeyError):continue
                    if ident not in pending:continue
                    dt=datetime.fromtimestamp(ts,timezone.utc)
                    if dt.year!=pending[ident] or dt>=stop:continue
                    native=(q.get('urls') or {}).get('web',{}).get('project') or ''
                    if not native or not KS.match(native) or not pathkey(native):continue
                    if (q.get('state') or '').casefold() not in {'successful','failed','canceled','suspended','live'}:continue
                    c=q.get('category') or {}
                    cat=(c.get('slug') or '') if isinstance(c,dict) else c if isinstance(c,str) else ''
                    title,blurb=tidy(q.get('name') or ''),tidy(q.get('blurb') or '')
                    if not title or not blurb:continue
                    examined[path.name].add(ident)
                    if conflict.search(title+' '+blurb):
                        held.add(ident)
                        continue
                    d=screening(cat,title,blurb,native)
                    if not d:continue
                    if ident in chosen:continue
                    rule,clues=d
                    status[(path.name,'candidate')]+=1
                    chosen[ident]=[dt.year,ident,rule,
                                   {'archive_snapshot':path.name,'line':n,'native_route':pathkey(native),
                                    'project_url':native,'launch_epoch':ts},clues]
                    evidence[ident]=[sha256(str(ident).encode()).hexdigest()[:10],ident,title,blurb,cat,rule,clues]
        print(path.name,len(examined[path.name]),len(chosen),flush=True)
    by=defaultdict(list)
    rows=[]
    for ident,row in chosen.items():
        if ident in held:
            status[(row[3]['archive_snapshot'],'withheld_snapshot_conflict')]+=1
            continue
        rows.append(row)
        annual[row[0]][row[2]]+=1
        by[row[2]].append(evidence[ident])
        status[(row[3]['archive_snapshot'],'adjudicated')]+=1
    rows.sort()
    (root/'snapshot-pitches-matches.json').write_text(json.dumps(rows,ensure_ascii=False))
    (root/'snapshot-pitches-summary.json').write_text(json.dumps(
        {'source_native_ids_checked':{k:len(v) for k,v in examined.items()},'by_year':annual,
         'snapshot_status':{a+'|'+b:v for (a,b),v in status.items()},'potential_game_ids_held':len(held)},ensure_ascii=False))
    (root/'snapshot-pitches-audit.json').write_text(json.dumps(
        {k:sorted(v)[:16] for k,v in by.items()},ensure_ascii=False))
    print(len(rows),Counter(r[2] for r in rows),flush=True)
if __name__=='__main__':main()
