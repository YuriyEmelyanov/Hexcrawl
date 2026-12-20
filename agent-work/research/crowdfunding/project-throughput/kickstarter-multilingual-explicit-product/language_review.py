"""Review previously unclassified Kickstarter rows with explicit product phrases."""
import csv
import gzip
import hashlib
import io
import json
import re
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import unquote
from extended import RG
from more_products import PROTECTED
from review import KS, PROTECT, tidy

root = Path(__file__).parent
pending, done = {}, set()
for prefix in ('ks-db','ks-apr2026','ks-late','ks-more','ks-rewards','ks-format','ks-profile','ks-updates'):
    for path in root.glob(prefix+'-*.tsv.gz'):
        year = int(path.name.rsplit('-',1)[1][:4])
        with gzip.open(path,'rt') as stream:
            for line in stream:
                native_id, verdict, *_ = line.rstrip().split('\t')
                native_id = int(native_id)
                if verdict.startswith('U'):
                    pending[native_id] = year
                else:
                    done.add(native_id)

previous_manual = json.loads((root/'published-manual-ks.json').read_text())
cutoff = json.loads((root/'kickstarter-cutoff.json').read_text())
capture_plan = json.loads(Path(sys.argv[2]).read_text())
done.update(map(int, previous_manual))
done.update(item['native_id'] for item in cutoff['exclude_from_all_sprint_counts'])
done.update(job[0] for job in capture_plan['jobs'])
for native_id in done:
    pending.pop(native_id,None)

PRODUCT = {
    'film & video': {
        'fr': r"court[ -]métrage|long[ -]métrage|série documentaire|film documentaire|réalisation (?:d['’]un|du) film|tournage (?:d['’]un|du|de notre) film",
        'es': r'película documental|rodaje de (?:una película|nuestro cortometraje|nuestro largometraje)|producción de (?:un|nuestro) cortometraje|mi (?:primer|segundo) cortometraje',
        'de': r'unser(?:en)? (?:ersten |neuen )?(?:kurzfilm|spielfilm|dokumentarfilm)|unser(?:en)? film (?:drehen|finanzieren)|den film (?:drehen|finanzieren)|unser(?:e)? dokumentation über',
        'it': r'il nostro (?:primo )?(?:cortometraggio|documentario|lungometraggio)|le riprese (?:del film|del documentario)',
    },
    'music': {
        'fr': r'enregistrement (?:d[eu]|de mon|de notre) (?:premier |nouvel )?album|sortie de (?:mon|notre) (?:premier |nouvel )?album|notre (?:premier|nouvel) (?:album|disque)',
        'es': r'(?:grabar|grabación de) (?:mi|nuestro|el) (?:primer |nuevo )?(?:disco|álbum)|nuestro (?:primer|segundo|nuevo) (?:disco|álbum)',
        'de': r'unser(?:es)? (?:erstes |neues )?album (?:aufnehmen|produzieren)|aufnahme unser(?:es)? (?:ersten |neuen )?albums|mein (?:erstes|neues) musikalbum',
        'it': r'incisione (?:del mio|del nostro) (?:primo |nuovo )?album|registrare (?:il mio|il nostro) (?:primo |nuovo )?(?:disco|album)',
    },
    'publishing': {
        'fr': r'mon (?:premier|nouveau) roman (?:historique|policier|autobiographique|d[’\x27]amour)|livre (?:de recettes|de cuisine|de poèmes)|(?:mon|notre|un) recueil de poèmes',
        'es': r'mi primera novela (?:histórica|romántica|policíaca)|recetario de|libro de (?:recetas|cocina|poesía)|poemario',
        'de': r'mein erstes (?:bilderbuch|kinderbuch|kochbuch)|kochbuch mit|unser (?:erstes|neues) kochbuch',
        'it': r'libro di (?:ricette|poesie)|il mio primo (?:libro di cucina|romanzo storico)',
    },
    'comics': {
        'fr': r'ma (?:première|nouvelle) bande dessinée|édition (?:de ma|de notre|d[’\x27]une) bande dessinée',
        'es': r'publicar (?:mi|nuestro) (?:primer |nuevo )?(?:cómic|tebeo)|mi (?:primer|nuevo) cómic',
        'de': r'mein (?:erstes|neues) comicbuch|unser (?:erstes|neues) comicbuch',
        'it': r'pubblicare (?:il mio|il nostro) (?:primo |nuovo )?fumetto',
    },
    'photography': {
        'fr': r'exposition photographique|(?:un|mon|notre) livre de photographies|édition d[’\x27]un livre photo',
        'es': r'exposición (?:fotográfica|de fotografía)|libro de (?:fotografías|fotografía)',
        'de': r'mein (?:erstes|neues) fotobuch|fotoausstellung in|ausstellung meiner fotos',
        'it': r'mostra fotografica|(?:mio|nostro) libro fotografico',
    },
    'theater': {
        'fr': r'financer (?:une|notre) pièce de théâtre|création (?:d[’\x27]un|du) spectacle théâtral|monter (?:une|notre) pièce de théâtre',
        'es': r'montaje de (?:una|nuestra) obra de teatro|estreno de (?:una|nuestra) obra teatral',
        'de': r'(?:(?:unser|ein) (?:neues )?theaterstück (?:inszenieren|aufführen)|aufführung (?:unseres|eines) theaterstücks)',
        'it': r'produrre (?:il nostro|uno) spettacolo teatrale',
    },
    'food': {
        'fr': r'ouverture (?:de notre|de mon|d[’\x27]un) (?:restaurant|boulangerie|pâtisserie|brasserie)|fabrication (?:de notre|de ma) bière artisanale',
        'es': r'abrir (?:mi|nuestro|un) (?:restaurante|panadería|pastelería)|elaborar (?:nuestra|mi propia) cerveza artesanal',
        'de': r'eröffnung (?:einer|unserer|meiner) (?:bäckerei|konditorei|brauerei)|unser eigenes bier brauen',
        'it': r'aprire (?:il mio|il nostro|un) (?:ristorante|panificio)|aprire (?:la mia|la nostra|una) pasticceria',
    },
}
PATTERNS = {
    category: {language: re.compile(r'\b(?:'+regex+r')\b',re.I) for language,regex in entries.items()}
    for category,entries in PRODUCT.items()
}
OTHER_SIGNAL = re.compile(
    r"(?i)\b(?:jeux?|jouer|jugadores?|juegos?|jugar|jogos?|jogadores?|spiel(?:e|en|er|system)|"
    r"spielen|brettspiel\w*|gioco|giochi|giocatori|reglas|règles|mapa(?:s)?|karten|"
    r"mappa|cartes? de (?:campagne|région)|gam(?:e|es|ing)|fantas[íy]|actual play|livestream)\b"
    r"|地図|骰子|遊戲|桌游|ロールプレイ|ボードゲーム|ボドゲ|ゲーム"
)
def decide(title, blurb, category, url):
    title, blurb = tidy(title), tidy(blurb)
    if not url or not KS.match(url) or len(title)<3 or len(blurb)<24 or len(blurb.split())<5:
        return None
    joined = title+' '+blurb
    if RG.search(joined) or PROTECT.search(joined) or PROTECTED.search(joined) or OTHER_SIGNAL.search(joined):
        return None
    for language, pattern in PATTERNS[category].items():
        if match := pattern.search(blurb):
            return language,match.group()
    return None

found = defaultdict(dict)
samples = defaultdict(list)
stats = defaultdict(Counter)
seen = set()
with zipfile.ZipFile(sys.argv[1]) as archive:
    member, = [name for name in archive.namelist() if name.lower().endswith('.csv') and 'full campaigns' in name.lower()]
    with archive.open(member) as source:
        for index,row in enumerate(csv.DictReader(io.TextIOWrapper(source,encoding='utf-8-sig')),1):
            try:
                native_id = int(row['id'])
            except (TypeError,ValueError):
                continue
            if native_id not in pending or native_id in seen:
                continue
            seen.add(native_id)
            year = pending[native_id]
            stats[year]['still_open_with_csv_row'] += 1
            url_section = (row.get('category_url') or '').split('/categories/',1)
            label = unquote(url_section[1]) if len(url_section)==2 else (
                row.get('category_parent_name') or row.get('category_name') or '')
            category = label.split('/')[0].strip().lower()
            if category not in PATTERNS:
                continue
            stats[year]['supported_category'] += 1
            result = decide(row.get('name'),row.get('blurb'),category,row.get('project_url'))
            if not result:
                continue
            language, phrase = result
            verdict = f'Y:{language}:{category}'
            found[year][native_id] = (verdict,index)
            stats[year][verdict] += 1
            ordering = hashlib.sha256(str(native_id).encode()).hexdigest()[:10]
            samples[verdict].append((ordering,native_id,row['name'],row['blurb'],phrase,row['project_url']))
for year, rows in sorted(found.items()):
    target = root/f'ks-language-{year}.tsv.gz'
    with target.open('wb') as dest, gzip.GzipFile(fileobj=dest,filename='',mode='wb',mtime=0) as writer:
        for native_id,(verdict,index) in sorted(rows.items()):
            writer.write(f'{native_id}\t{verdict}\t{index}\n'.encode())
    stats[year]['new_reviewed'] = len(rows)
    stats[year]['sha256_gzip'] = hashlib.sha256(target.read_bytes()).hexdigest()
(root/'ks-language-audit.json').write_text(json.dumps({tag: sorted(rows)[:5] for tag,rows in samples.items()},ensure_ascii=False,indent=2))
(root/'ks-language-summary.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2))
print({y: [v['still_open_with_csv_row'],v['new_reviewed']] for y,v in sorted(stats.items())})
