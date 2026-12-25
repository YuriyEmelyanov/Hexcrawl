"""Cross-check archived native Ulule offers against prior review and alias guards."""
import gzip,json,re,unicodedata
from collections import Counter,defaultdict
from pathlib import Path
from urllib.parse import urlsplit
from review_stock import root,walk
from ulule_extra_rules import MORE_RULES

rules = {
    'screen': ({4,16},r"\b(?:court[\s-]m[ée]trage|long[\s-]m[ée]trage|film\s+(?:documentaire|de\s+fiction|de\s+fin\s+d.[ée]tudes|d.animation|r[ée]alis[ée]\s+par)|documentaire\s+(?:sur|de\s+cr[ée]ation|sonore)|projection\s+(?:du\s+film|d.un\s+documentaire)|festival\s+du\s+film)\b"),
    'music': ({3,20},r"\b(?:album\s+(?:de\s+(?:chansons|jazz|musique|rap)|studio|live|en\s+vinyle)|(?:notre|mon|son)\s+(?:premier|deuxi[èe]me|nouvel)\s+album|(?:enregistrement|pressage|mixage)\s+(?:du\s+(?:disque|vinyle)|d.un\s+album|de\s+notre\s+album)|concert\s+(?:de\s+musique|symphonique|de\s+jazz)|quatuor\s+[àa]\s+cordes|sortie\s+(?:du\s+single|d.un\s+disque))\b"),
    'visual arts': ({7,40,41,42},r"\b(?:exposition\s+(?:de\s+(?:photographies|peinture|c[ée]ramiques|portraits)|photographique)|tirages?\s+(?:photos?|photographiques|argentiques)|r[ée]sidence\s+(?:artistique|de\s+photographie)|fresque\s+murale|livre\s+de\s+photographies|reportage\s+(?:photo|photographique))\b"),
    'literary publication': ({7,42,45},r"\b(?:recueil\s+(?:de\s+(?:po[èe]mes|nouvelles|po[ée]sie|recettes)|po[ée]tique)|roman\s+(?:historique|autobiographique|policier|graphique\s+autobiographique)|(?:publier|publication\s+de)\s+(?:(?:mon|notre|un|son)\s+)?(?:premier\s+)?(?:roman|recueil|album\s+jeunesse)|livre\s+(?:de\s+cuisine|illustr[ée]\s+pour\s+(?:les\s+)?enfants)|album\s+illustr[ée]\s+pour\s+(?:les\s+)?enfants)\b"),
    'live arts': ({20,41},r"\b(?:spectacle\s+(?:de\s+danse|chor[ée]graphique|de\s+marionnettes|de\s+cirque)|pi[èe]ce\s+de\s+th[ée][âa]tre|cr[ée]ation\s+chor[ée]graphique|compagnie\s+de\s+(?:th[ée][âa]tre|danse)|concert\s+de\s+musique|cours\s+de\s+danse)\b"),
    'food and farm': ({19,40,44,56},r"\b(?:p[âa]tisserie\s+(?:artisanale|v[ée]g[ée]tale)|[ée]picerie\s+(?:solidaire|bio|vrac)|mara[îi]chage\s+(?:bio|biologique)|(?:micro.brasserie|bi[èe]res?\s+artisanales?|savonnerie\s+artisanale)|production\s+de\s+(?:fromage|miel|l[ée]gumes\s+bio)|(?:food[\s-]truck|restaurant\s+v[ée]g[ée]tarien)|installation\s+(?:de\s+ruches|d.une\s+miellerie))\b"),
    'physical apparel': ({39,40,44},r"\b(?:sacs?\s+[àa]\s+dos\s+(?:con[çc]us?|s[ée]curis[ée]s?|brevet[ée]s?|imperm[ée]ables?)|t[\s-]shirts?\s+(?:en\s+coton|fabriqu[ée]s|bio)|boucles\s+d.oreilles|lingerie\s+(?:[ée]thique|fran[çc]aise)|maillots?\s+de\s+bain|chaussures\s+(?:de\s+sport|fabriqu[ée]es|en\s+cuir)|savons?\s+saponifi[ée]s?\s+[àa]\s+froid|bracelets?\s+en\s+(?:or|argent|cuir)|cr[èe]me\s+hydratante)\b"),
    'medical or civil use': ({9,19,21,24,37,43,44,56,63},r"\b(?:coffret\s+de\s+soins\s+capillaires|masques?\s+capillaires|soins\s+(?:dentaires|v[ée]t[ée]rinaires)|d[ée]pistage\s+du\s+(?:cancer|diab[èe]te)|recherche\s+sur\s+le\s+cancer|mat[ée]riel\s+(?:m[ée]dical|scolaire)\s+pour|restauration\s+d.(?:un|une)\s+(?:[ée]glise|ch[âa]teau|moulin|chapelle)|r[ée]novation\s+d.une\s+[ée]cole|construction\s+d.(?:un\s+orphelinat|une\s+[ée]cole)|refuge\s+pour\s+(?:chats|chiens)|installation\s+d.un\s+nouveau\s+forage|puits\s+d.eau\s+potable)\b")
}
patterns={code:(tags,re.compile(pattern,re.I)) for code,(tags,pattern) in MORE_RULES.items()}
hold=re.compile(r'(?i)\b(?:jdr|ttrpg|rpg|r[ôo]list\w*|jeux?\s+de\s+r[ôo]les?|jeux?\s+de\s+plateau|jeux?\s+de\s+soci[ée]t[ée]|hex\w*|dungeons?|donjons?|cartograph\w*|carte\s+(?:interactive|r[ée]gionale)|figurines?|d[ée]s\s+(?:de|pour)|game\s+master|sandbox|livre\s+dont\s+vous\s+[êe]tes|aventure\s+interactive|cr[ée]ation\s+de\s+cartes)\b')
base=root/'ulule'
guard={str(json.loads(row)["native_id"]) for row in (root/"ulule-second.ndjson").open()}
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
(root/'ulule-additional.ndjson').write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in out))
(root/'ulule-additional-source-summary.json').write_text(json.dumps({'counts':stats,'sources':sorted(sources),'prior_ledger_size':len(guard),'archived_2010_route_guard':len(historical_routes)},indent=2))
print(stats,len(out))
