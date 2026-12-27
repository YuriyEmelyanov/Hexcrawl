"""Cross-check archived native Ulule offers against prior review and alias guards."""
import gzip,json,re,unicodedata
from collections import Counter,defaultdict
from pathlib import Path
from urllib.parse import urlsplit
from review_stock import root,walk


patterns={}
for code,terms in json.loads((root/'ulule25_terms.json').read_text()).items():
    terms=sorted(set(terms.split(', ')),key=lambda t:(-len(t),t))
    patterns[code]=re.compile(r"\b(?:"+"|".join(re.escape(t) for t in terms)+r")\b",re.I)
more_hold=re.compile(r"(?i)\b(?:fantastique|fantasy|ludique|ludothèque|jeux?|joueurs?|joueuses?|cartes?|univers|créatures?|scénarios?|dés|atlas|donjons?|cartograph\w*|jeu de rôle|aventure\w*|rôliste\w*)\b")
action=re.compile(r"\b(?:mon|ma|notre|financer|fabrication|créer|créer|création|produire|production|confection|ouverture|soutenir|achetons|achat|acheter|avec|pour|lancer|aménager|rénover|restaurer|installer|frais|aide|faire|tournage|édition)\b")
hold=re.compile(r'(?i)\b(?:jdr|ttrpg|rpg|r[ôo]list\w*|jeux?\s+de\s+r[ôo]les?|jeux?\s+de\s+plateau|jeux?\s+de\s+soci[ée]t[ée]|hex\w*|dungeons?|donjons?|cartograph\w*|carte\s+(?:interactive|r[ée]gionale)|figurines?|d[ée]s\s+(?:de|pour)|game\s+master|sandbox|livre\s+dont\s+vous\s+[êe]tes|aventure\s+interactive|cr[ée]ation\s+de\s+cartes)\b')
base=root/'ulule'
guard={str(json.loads(row)["native_id"]) for name in ("ulule-second","ulule-additional","ulule-event-and-purpose","ulule4-form","ulule6-form") for row in (root/(name+".ndjson")).open()}
early = root / "ulule-history/early-platforms-results.json.gz"
historical_routes={r["native_route"] for r in json.load(gzip.open(early,"rt")) if r.get("platform")=="Ulule" and r.get("native_route")}
for f in root.glob('repo/**/native-history-guard-*.json'):
    guard.update(str(i) for i in json.loads(f.read_text()).get('Ulule',[]))
for f in [*(base.glob('*decisions.json')), *((root/'ulule-history').glob('*decisions.json')),*(base.glob('*run-native-decisions-by-platform.json')),*(root.glob('repo/**/*ulule*decisions.json')),*(root.glob('repo/**/run-native-decisions-by-platform.json'))]:
    for row in walk(json.loads(f.read_text())):
        if row.get('platform','').lower()=='ulule' and (key:=row.get('native_id') or row.get('id')):
            guard.add(str(key))
        guard.update(v.split(':',1)[1] for v in row.get('keys',[]) if isinstance(v,str) and v.startswith('Ulule:'))
for ref in sorted(root.glob('readback-*/refs.tsv')):
    for line in ref.read_text().splitlines():
        index, _, _, platform, *_ = line.split('\t')
        if platform == 'Ulule':
            for record in map(json.loads,(ref.parent/(index+'.ndjson')).open()):
                guard.add(str(record[0] if isinstance(record,list) else record['native_id']))
def normalize(s):
    return ' '.join(re.findall(r'[^\W_]+',unicodedata.normalize('NFKC',s or '').casefold()))
sources=set()
seen=defaultdict(set)
slugs=defaultdict(set)
signatures=defaultdict(set)
pitch_ids=defaultdict(set)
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
                if len(sig[1].split()) >= 6:
                    pitch_ids[sig[1]].add(nid)
            text=' '.join((title+' '+pitch).split())
            if hold.search(text) or more_hold.search(text):
                protected.add(nid)
                continue
            if str(nid) in guard or slug in historical_routes or not title or len(re.findall(r'[^\W\d_]+',pitch))<4 or nid in potential:
                continue
            if sig[0]==sig[1] or len(sig[1].split())<6:continue
            for code,pattern in patterns.items():
                if (hit:=pattern.search(sig[1])) and (hit.group() in sig[0] or (len(sig[1].split())>=9 and action.search(sig[1]))):
                    potential[nid]={'platform':'Ulule','native_id':nid,'launch_utc':date,'canonical_url':url,
                        'title':title,'pitch':pitch,'tag':r.get('tag_id'),'rule':code,
                        'matched_offer_phrase':hit.group(),'record_locator':{'archive':source_map[f.name],
                                  'offset':page.get('meta',{}).get('offset'),'source_url':page['source_url'],'id':nid},
                        'status':'excluded_explicit_non_target_offer'}
                    break
aliases={n for group in (*slugs.values(),*signatures.values(),*pitch_ids.values()) if len(group)>1 for n in group}
conflicts={n for n,dates in seen.items() if len(dates)>1}
valid=set(seen)-aliases-conflicts
stats.update(archive_valid_union=len(valid),verified_or_held_prior=len(guard),in_archive_guard=len({int(i) for i in guard if i.isdigit()}&valid),aliases=len(aliases),conflicts=len(conflicts))
out=[]
for nid,row in sorted(potential.items()):
    if nid in valid and nid not in protected and nid not in {210748,164702,21897,143367,88760,226105,107698,128025,88574,16074,16591,120186,216932,225725}:
        out.append(row)
        stats[row['rule']]+=1
(root/'ulule25-form.ndjson').write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in out))
(root/'ulule25-audit.json').write_text(json.dumps({'counts':stats,'sources':sorted(sources),'prior_ledger_size':len(guard),'archived_2010_route_guard':len(historical_routes)},indent=2))
print(stats,len(out))
