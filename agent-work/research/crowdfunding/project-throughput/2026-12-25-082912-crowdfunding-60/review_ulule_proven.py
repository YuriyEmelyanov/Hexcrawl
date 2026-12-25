"""Cross-check archived native Ulule offers against prior review and alias guards."""
import gzip,json,re,unicodedata
from collections import Counter,defaultdict
from pathlib import Path
from urllib.parse import urlsplit
from review_stock import root,walk
from ulule_proven_purpose import MORE_RULES,RALLY_CONTEXT

patterns={code:(tags,re.compile(pattern,re.I)) for code,(tags,pattern) in MORE_RULES.items()}
hold=re.compile(r'(?i)\b(?:jdr|ttrpg|rpg|r[ôo]list\w*|jeux?\s+de\s+r[ôo]les?|jeux?\s+de\s+plateau|jeux?\s+de\s+soci[ée]t[ée]|hex\w*|dungeons?|donjons?|cartograph\w*|carte\s+(?:interactive|r[ée]gionale)|figurines?|d[ée]s\s+(?:de|pour)|game\s+master|sandbox|livre\s+dont\s+vous\s+[êe]tes|aventure\s+interactive|cr[ée]ation\s+de\s+cartes)\b')
base=root/'ulule'
guard={str(json.loads(row)["native_id"]) for name in ("ulule-second","ulule-additional") for row in (root/(name+".ndjson")).open()}
early = root / "ulule-history/early-platforms-results.json.gz"
historical_routes={r["native_route"] for r in json.load(gzip.open(early,"rt")) if r.get("platform")=="Ulule" and r.get("native_route")}
for f in root.glob('repo/**/native-history-guard-*.json'):
    guard.update(str(i) for i in json.loads(f.read_text()).get('Ulule',[]))
for f in [*(base.glob('*decisions.json')), *((root/'ulule-history').glob('*decisions.json')),*(base.glob('*run-native-decisions-by-platform.json')),*(root.glob('repo/**/*ulule*decisions.json')),*(root.glob('repo/**/run-native-decisions-by-platform.json'))]:
    for row in walk(json.loads(f.read_text())):
        if row.get('platform','').lower()=='ulule' and (key:=row.get('native_id') or row.get('id')):
            guard.add(str(key))
        guard.update(v.split(':',1)[1] for v in row.get('keys',[]) if isinstance(v,str) and v.startswith('Ulule:'))
def normalize(s):
    return ' '.join(re.findall(r'[^\W_]+',unicodedata.normalize('NFKC',s or '').casefold()))
sources=set()
seen=defaultdict(set)
slugs=defaultdict(set)
signatures=defaultdict(set)
potential={}
protected=set()
source_map={Path(l.strip()).name:l.strip() for l in (root/'ulpaths').open() if l.strip().endswith('.json.gz')}
stats=Counter()
for f in sorted(base.glob('*offsets*.json.gz')):
    assert f.name in source_map
    pages=json.load(gzip.open(f,'rt'))
    for page in pages if isinstance(pages,list) else [pages]:
        projects=page.get('projects',[])
        if not projects:
            continue
        sources.add(source_map[f.name])
        for r in projects:
            date,nid,slug,url=r.get('date_start') or '',r.get('id'),r.get('slug'),r.get('absolute_url') or ''
            if not (isinstance(nid,int) and '2010-01-01'<=date<'2026-12-04' and slug and urlsplit(url).path.strip('/')==slug and r.get('finished') is True):
                continue
            seen[nid].add((date,slug))
            slugs[slug].add(nid)
            lang=r.get('lang') or 'fr'
            title=r.get('name_'+lang) or r.get('name_fr') or r.get('name_en') or ''
            pitch=r.get('subtitle_'+lang) or r.get('subtitle_fr') or r.get('subtitle_en') or ''
            sig=normalize(title),normalize(pitch)
            if all(sig):
                signatures[sig].add(nid)
            text=' '.join((title+' '+pitch).split())
            if hold.search(text):
                protected.add(nid)
                continue
            if str(nid) in guard or slug in historical_routes or not title or len(re.findall(r'[^\W\d_]+',pitch))<4 or nid in potential:
                continue
            for code,(tags,pattern) in patterns.items():
                if code=='participation in named sporting event' and not re.search(RALLY_CONTEXT,' '.join(pitch.split())):
                    continue
                if r.get('tag_id') in tags and (hit:=pattern.search(text)):
                    potential[nid]={'platform':'Ulule','native_id':nid,'launch_utc':date,'canonical_url':url,
                        'title':title,'pitch':pitch,'tag':r.get('tag_id'),'rule':code,
                        'matched_offer_phrase':hit.group(),'record_locator':{'archive':source_map[f.name],
                                  'offset':page.get('meta',{}).get('offset'),'source_url':page['source_url'],'id':nid},
                        'status':'excluded_explicit_non_target_offer'}
                    break
aliases={n for group in (*slugs.values(),*signatures.values()) if len(group)>1 for n in group}
conflicts={n for n,dates in seen.items() if len(dates)>1}
valid=set(seen)-aliases-conflicts
stats.update(archive_valid_union=len(valid),verified_or_held_prior=len(guard),in_archive_guard=len({int(i) for i in guard if i.isdigit()}&valid),aliases=len(aliases),conflicts=len(conflicts))
out=[]
for nid,row in sorted(potential.items()):
    if nid in valid and nid not in protected:
        out.append(row)
        stats[row['rule']]+=1
(root/'ulule-event-and-purpose.ndjson').write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in out))
(root/'ulule-event-audit.json').write_text(json.dumps({'counts':stats,'sources':sorted(sources),'prior_ledger_size':len(guard),'archived_2010_route_guard':len(historical_routes)},indent=2))
print(stats,len(out))
