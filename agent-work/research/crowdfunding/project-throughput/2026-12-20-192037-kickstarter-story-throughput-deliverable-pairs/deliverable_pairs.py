"""Look for affirmative, tightly specified deliverables in the unresolved native CSV."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import json
import re

from pending import pending_ids, source_rows
from review import KS, tidy

root = Path(__file__).parent
before = root.parent / 'hx1725'
regional = re.compile(
    r"(?i)\b(?:hex(?:es|es-grid|map|maps|agon\w*|crawl\w*|\b)|point[ -]?crawl\w*|"
    r"regional\s+(?:map|tile|atlas)|wilderness\s+(?:travel|explor\w*)|overland|world[ -]?build\w*|cartograph\w*|"
    r"map[ -]?mak\w*|terrain\s+(?:editor|generator|tile)|session\s+zero|game\s+master|gm\s+(?:screen|toolkit|guide)|"
    r"table[ -]?top\s+(?:rpg|game|role[ -]?play\w*|adventure)|pen[ -]and[ -]paper|sourcebook|campaign\s+(?:book|setting|module|guide)|"
    r"rollenspiel|jeux?\s+de\s+r[oô]le|juegos?\s+de\s+rol|dungeons?\s+(?:and|&)\s+dragons|d\s*&\s*d|dnd|"
    r"ttrpg|shadowdark|m[oö]rk\s*borg|old[ -]school\s+essentials|pathfinder|fate\s+core|osr\s+(?:rpg|game))\b|[гх]екс|ролев")
mixed = re.compile(
    r"(?i)\b(?:rulebook|handbook|gamebook|dice|board[ -]?games?|card[ -]?games?|figurine|miniatur\w*|"
    r"stl\s+files?|table[ -]?top|role[ -]play\w*\s+(?:rules|system)|playing\s+cards?|physical\s+game|"
    r"printed\s+game|print\s+(?:and|&)\s+play|map\s+editor|procedural\s+map|collector\w*\s+box|"
    r"board\s+gaming|discovery\s+tables?|kit\s+for\s+(?:game|gamers))\b")
digital = re.compile(
    r"(?i)\b(?:steam\s*(?:deck|key|community|greenlight|release|early\s+access|wishlist)|"
    r"(?:on|for|to|via|coming\s+to|available\s+on)\s+(?:steam|playstation(?:\s+[345])?|xbox(?:\s+one)?|pc|"
    r"nintendo\s+switch|itch\.io|ios|android|windows|macos|linux)|pc\s*[/&]\s*(?:mac|linux)|"
    r"steam\s+or\s+(?:gog|itch\.io)|"
    r"downloadable\s+(?:pc|mac|windows|linux)\s+game|for\s+both\s+mac\s+and\s+pc)\b")
genre = re.compile(
    r"(?i)\b(?:visual\s+novels?|dating\s+sim\w*|side[ -]scrolling\s+(?:action|game|platformer)|"
    r"first[ -]person\s+(?:horror\s+game|shooter|video\s+game)|(?:2d|3d|pixel[ -]art)\s+(?:action\s+)?platformer|"
    r"rhythm\s+(?:video\s+)?game|(?:video|console|computer)\s+game|gameboy\s+game|"
    r"physics[ -]based\s+puzzle\s+game|tower\s+defense\s+(?:video\s+)?game|racing\s+(?:video\s+)?game)\b")
driver = re.compile(
    r"(?i)\b(?:our|my|a|an|the|this)\s+(?:upcoming\s+|new\s+|own\s+|first\s+|interactive\s+|original\s+)?"
    r"(?:visual\s+novel|dating\s+sim\w*)\b|\b(?:release|develop\w*|fund\w*|mak\w*|creat\w*|"
    r"localiz\w*|voic\w*|translat\w*)\b.{0,50}\b(?:visual\s+novel|dating\s+sim\w*)\b")
deliverables = {
    'screen-distribution': (
        {'film & video','art','music','journalism','dance','publishing','comics'},
        re.compile(r"(?i)\b(?:premier\w*|screen\w*|film\s+festival|post[ -]production|film\s+crew|shooting\s+locations|dvd\s+copy)\b"),
        re.compile(r"(?i)\b(?:film|movie|short\s+documentary|animated\s+short|video\s+documentary|animated\s+feature)\b"),
        re.compile(r"(?i)\b(?:independent|debut|feature[ -]length|short|animated|documentary|student|silent|original|first)\s+"
                   r"(?:drama\s+|comedy\s+|horror\s+|action\s+|animated\s+|thriller\s+)?(?:film|movie)\b")),
    'album-recording': (
        {'music','film & video','art','dance'},
        re.compile(r"(?i)\b(?:studio\s+time|recording\s+studio|mixing\s+and\s+mastering|"
                   r"record\s+(?:our|my|a|an|the)\s+|press\w*\s+vinyl|vinyl\s+pressing|on\s+vinyl|live\s+album)\b"),
        re.compile(r"(?i)\b(?:album|record|vinyl|debut\s+ep|original\s+songs)\b"),
        re.compile(r"(?i)\b(?:release|record|complete|fund|finish|mix|manufacture|produce|press\w*)\b.{0,60}"
                   r"\b(?:album|ep|vinyl(?:\s+record)?|cd|original\s+songs)\b")),
}

def screen(category, title, blurb, url):
    title, blurb = tidy(title), tidy(blurb)
    if not KS.match(url) or len(title) < 3 or len(blurb) < 30:
        return
    combined = title + ' ' + blurb
    if regional.search(combined) or mixed.search(combined):
        return
    if g := genre.search(blurb):
        if p := digital.search(combined):
            return 'online-or-console-game', [g.group(), p.group()]
        if d := driver.search(blurb):
            if re.search(r'(?i)\b(?:visual\s+novel|dating\s+sim\w*)\b',title):
                return 'titled-visual-novel', [g.group(), d.group()]
    for rule, (categories, medium, title_anchor, hook) in deliverables.items():
        if category.split('/')[0] not in categories:
            continue
        if (m := medium.search(blurb)) and title_anchor.search(title) and (h := hook.search(blurb)):
            return rule, [m.group(), h.group()]

def exclude_inflight(prior):
    for name in ('explicit-matches.json','item-matches.json','game-matches.json','hex-all.json',
                 'media-matches.json','catalog-matches.json','reward-purpose-matches.json'):
        for row in json.loads((root / name).read_text()):
            prior.pop(row['id'] if isinstance(row, dict) else row[1], None)
    for plan in (before / 'story-resume-plan.json.gz', root / 'recent-plan.json.gz', root / 'extra-plan.json.gz'):
        with gzip.open(plan, 'rt') as f:
            for row in json.load(f)['jobs']:
                prior.pop(row[0], None)

def main():
    pending = pending_ids()
    exclude_inflight(pending)
    samples, stats, rows = defaultdict(list), defaultdict(Counter), []
    for ident, year, row_hint, category, title, blurb, url in source_rows(pending):
        stats[year]['dated_rows_examined'] += 1
        decision = screen(category, title, blurb, url)
        if decision:
            rule, locators = decision
            stats[year][rule] += 1
            rows.append([year, ident, rule, row_hint, locators])
            samples[rule].append([sha256(str(ident).encode()).hexdigest()[:10],
                                  ident, title, blurb, category, locators])
    rows.sort()
    (root / 'deliverable-pairs-matches.json').write_text(json.dumps(rows,ensure_ascii=False))
    (root / 'deliverable-pairs-summary.json').write_text(json.dumps({'scanned_by_year':stats}, ensure_ascii=False))
    (root / 'deliverable-pairs-audit.json').write_text(json.dumps(
        {rule:sorted(rows)[:45] for rule,rows in samples.items()},ensure_ascii=False))
    print(len(rows), Counter(r[2] for r in rows))

if __name__ == '__main__':
    main()
