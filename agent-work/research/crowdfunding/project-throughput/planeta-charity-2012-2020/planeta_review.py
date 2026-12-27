"""Reconcile public Planeta charity campaign dates and descriptions to exact original routes."""
import csv
import gzip
import hashlib
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from lxml import html

p=Path(sys.argv[1])
raw=Path(sys.argv[2])
out=Path(__file__).parent
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def norm(txt):
    return ' '.join(unicodedata.normalize('NFKC',txt).replace('ё','е').replace('Ё','Е').lower().split())
def node_text(e):
    return ' '.join(e.itertext()).strip()
route_pattern=re.compile(r'^/campaigns/([a-z0-9_-]+)/?(?:\?[^#]*)?$',re.I)
keyword=re.compile(r'''(?ix)гекс\w*|hex\s*-?crawl|\b(?:настольн\w*|ролев\w*|игротек\w*|картограф\w*|мастерск\w*\s+(?:настольн|игр)|игров\w*\s+мир|сеттинг\w*|фэнтези|фентези|миниатюр\w*|карт\w*\s+мир\w*|карт\w*\s+регион\w*|игров\w*\s+систем\w*|rpg|ttrpg|dnd|d20|геймдизайн\w*|пазл\w*|головоломк\w*|квест\w*)\b''')
pat=re.compile(r'''(?ix)\b(?:средств\w*|фонд\w*|сбор\w*|помог\w*|помощ\w*|пожертвован\w*|приют\w*|животн\w*|сирот\w*|больниц\w*|госпитал\w*|детск\w*\s+дом|лечен\w*|лекарств\w*|благотворительн\w*|социализац\w*|волонт[её]р\w*|гуманитарн\w*)\b''')
rawtext=raw.read_text(errors='strict')
pieces=re.split(r'(?=<html\b)',rawtext,flags=re.I)
known=defaultdict(set)
titles=defaultdict(set)
routefields=defaultdict(set)
pages=[]
for block in pieces:
    if '/campaigns/' not in block:
        continue
    doc=html.fromstring(block)
    pg=hashlib.sha256(block.encode()).hexdigest()
    count=0
    for card in doc.xpath('//pl-campaign-card'):
        titles_el=card.xpath('.//*[contains(concat(" ", normalize-space(@class), " "), " project-card_name ")]/a')
        desc_el=card.xpath('.//*[contains(concat(" ", normalize-space(@class), " "), " project-card_descr ")]')
        if len(titles_el)!=1 or len(desc_el)!=1:continue
        href=titles_el[0].get('href','')
        match=route_pattern.match(href)
        if not match:
            continue
        t,d=norm(node_text(titles_el[0])),norm(node_text(desc_el[0]))
        if not t or not d:
            continue
        ident=match[1].lower()
        known[t,d].add(ident)
        titles[t].add(ident)
        routefields[ident].add((t,d,pg))
        count+=1
    pages.append((pg,count))
with p.open(encoding='utf-8-sig',newline='') as fp:
    rows=list(csv.DictReader(fp,delimiter='\t'))
parsed=defaultdict(list)
pre=Counter()
for ri,r in enumerate(rows,1):
    t,brief=norm(r['Title']),norm(r['Briefly'])
    keys=known.get((t,brief),set())
    if not keys:
        pre['no_exact_title_and_short_pitch_join']+=1
        continue
    if len(keys)!=1:
        pre['multiple_ambiguous_routes']+=1
        continue
    k=next(iter(keys))
    try:
        date=datetime.strptime(r['Started'].strip(),'%d %b %Y').date()
    except ValueError:
        pre['bad_original_date']+=1
        continue
    if not 2010<=date.year<=2026:
        pre['outside_original_scope']+=1
        continue
    substantive=len(brief)>=35 and len((r['Description'] or '').strip())>=80
    if keyword.search(t+' '+brief+' '+norm(r['Description'])):
        verdict='U:possible_game_or_mixed_scope'
    elif not substantive or not pat.search(brief+' '+t+' '+norm(r['Description'])[:1600]):
        verdict='U:insufficient_affirmative_cause_text'
    else:
        verdict='E:charitable_cause'
    match_page=sorted(pg for mt,md,pg in routefields[k] if mt==t and md==brief)[0]
    parsed[k].append((date,ri,verdict,match_page))
stats=defaultdict(Counter)
output=[]
dups=[]
for k, rs in sorted(parsed.items()):
    dates={a for a,*_ in rs}
    if len(dates)!=1:
        pre['native_route_date_conflict']+=1
        dups.append({'route':k,'tsv_record_indices':[r[1] for r in rs],'dates':[d.isoformat() for d in dates]})
        continue
    date,ri,v,pg=rs[0]
    if len({r[2] for r in rs})>1:
        v='U:duplicate_record_requires_reconciliation'
    stats[date.year][v]+=1
    stats[date.year]['duplicate_source_records']+=len(rs)-1
    output.append((k,date.isoformat(),v,ri,pg))
dest=out/'planeta-charity.tsv.gz'
with dest.open('wb') as op,gzip.GzipFile(fileobj=op,filename='',mode='wb',mtime=0) as writer:
    for row in output:
        writer.write('\t'.join(map(str,row)).encode()+b'\n')
meta={'observed_html_distinct_native_routes':len(routefields),'catalog_pages':pages,'source_records':len(rows),'unmatched_records':pre,
      'conflicting_route_dates':dups,'exact_joined_unique':len(output),'by_year':stats,
      'reviewed':sum(1 for x in output if x[2].startswith('E:')),'pending':sum(1 for x in output if x[2].startswith('U:')),
      'source_sha256':{p.name:digest(p),raw.name:digest(raw)},'ledger_sha256':digest(dest)}
(out/'planeta-charity-summary.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
print({k:v for k,v in meta.items() if k not in ('catalog_pages','conflicting_route_dates','by_year')})
print({y:dict(s) for y,s in sorted(stats.items())})
