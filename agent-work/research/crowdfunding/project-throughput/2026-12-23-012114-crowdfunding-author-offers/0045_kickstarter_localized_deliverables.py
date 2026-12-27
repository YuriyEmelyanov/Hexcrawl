"""Find verifiable author offer clusters in open Kickstarter creator pitches."""
import collections
from importlib import import_module
import json
from pathlib import Path
import re
import sqlite3

root = Path(__file__).parent
upper = import_module("2016_xridge_story_classification").BLOCK
prior = set(json.loads((root / "r5-throughput-exact-known-for-next.json").read_text()))
pending = {row[1]: row for row in map(json.loads, (root / "r5-kickstarter-next-cache-keys.jsonl").open()) if row[1] not in prior}
for r in json.loads((root / "r6-kickstarter-ranked.json").read_text()):
    pending.pop(r["native_id"], None)
guard = re.compile(r"\b(?:games?|gaming|hex(?:ag\w+|crawl\w*|map\w*)?|dice|maps?|2d6|d20s?|rol\b|juego\w*|jouer|jeux?|pièces? de jeu|jogos?|"
                   r"roleplay\w*|schauplatz|würfel\w*|rollenspiel\w*|brettspiel\w*|cartes de jeux?|gioco\w*|"
                   r"aventura interactiva|avventura interattiva|ludico|lúdico|jeu de rôle|sistema de juego|avatar|interactive)\b",re.I)
families = {
    "french_stage_or_screen": (r"\b(?:court[ -]métrage|long[ -]métrage|film documentaire|pièce de théâtre|spectacle vivant|spectacle musical)\b",
                               r"\b(?:tournage|acteu\w+|scénario|réalis\w+|spectacle|acteur\w*|cinéma|pièce|comédien\w*|festival|danse|représentation|produire|production|financ\w+)\b"),
    "french_music_recording":(r"\b(?:premier album|nouvel album|premier e\.?p\.?|enregistrement du disque|enregistrer un album)\b",
                              r"\b(?:studio|enregistrement|guitares?|chansons?|CD|vinyle|musical\w*|musiciens?|groupe|album|premier|deuxième)\b"),
    "language_static_editions":(r"\b(?:livre illustré|livre de poésie|recueil de poèmes|bande[ -]dessinée|novela gráfica|libro de (?:fotos|poemas|recetas)|libro ilustrado|libro de cocina|álbum ilustrado|libro di (?:poesie|ricette)|fotobuch)\b",
                             r"\b(?:illustr\w+|publi\w+|édit\w+|verlag|fotogra\w+|druck\w*|páginas?|paginas?|seiten|recetas|edición|histori\w+|cuentos|historias|colección|personnages?|auteurs?)\b"),
    "spanish_recorded_or_screen":(r"\b(?:cortometraje|largometraje|película documental|pelicula documental|primer disco|primer [áa]lbum|nuevo disco|[áa]lbum musical)\b",
                                  r"\b(?:rodaje|equipo|música|musica|estudio|escenas|producci[óo]n|grabar|grabaci[óo]n|estreno|actores|miembros|canciones|financi\w+|cinematográ\w+|festival|director)\b"),
    "german_stage_or_screen":(r"\b(?:kurzfilm|dokumentarfilm|spielfilm|theaterstück|bühnenstück|debutalbum|erstes album|musikalbum)\b",
                              r"\b(?:kino|trailer|dreh\w*|vorstellung|auftritt|aufführung|regie|bühne|schauspiel\w*|musik\w*|lieder|tonstudio|aufnahm\w*|produktion|finanzier\w+)\b"),
    "japanese_static_media":(r"(?:写真集|短編映画|長編映画|ドキュメンタリー映画|音楽アルバム|デビューアルバム|舞台公演)",
                              r"(?:撮影|映画祭|制作|印刷|楽曲|音楽|劇場|上演|公演|発売|出版|録音|監督)"),
}
rules = [(code,re.compile(a,re.I),re.compile(b,re.I)) for code,(a,b) in families.items()]
groups=collections.defaultdict(list)
for fname in ("1621-creator-cache.sqlite","171944-bitmorse-source.sqlite"):
    with sqlite3.connect(root / fname) as db:
        for record in db.execute("select * from archives"):
            if record[0] in pending:
                groups[record[0]].append(record)
records=[]
for nid,repeats in groups.items():
    expected=pending[nid]
    matching=[r for r in repeats if (r[7],r[8],r[9])==(expected[2],expected[3],expected[4])]
    if not matching or any(guard.search((r[1] or "")+" "+(r[6] or "")) or upper.search((r[1] or "")+" "+(r[6] or "")) for r in repeats):
        continue
    nid,title,dt,category,outcome,route,pitch,source,line,member,identity,group=matching[0]
    if len(pitch)<45:
        continue
    for code,offer,proof in rules:
        a=offer.search(title+" "+pitch)
        b=next((x for x in proof.finditer(pitch) if not a or x.group().casefold() not in a.group().casefold()),None)
        if not (a and b):
            continue
        records.append(dict(platform="Kickstarter",native_id=nid,launch_year=int(dt[:4]),launch_utc=dt,title=title,
                            pitch=pitch,canonical_url=route,outcome_as_reported=outcome,source_category=category,
                            source_url=source,source_locator={"file_or_archive_member":member,"physical_line":line,
                            "archive_group":group,"identity_source":identity},rule_id=code,terms=[a.group(),b.group()]))
        break
records.sort(key=lambda r:(r["launch_year"]>2018,r["rule_id"],r["launch_year"],r["native_id"]))
(root/"r6-localized-offers.json").write_text(json.dumps(records,ensure_ascii=False))
print(len(records),collections.Counter(r["rule_id"] for r in records))
