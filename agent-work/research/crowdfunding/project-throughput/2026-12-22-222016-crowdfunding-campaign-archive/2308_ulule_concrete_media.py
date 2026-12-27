"""Find previously open Ulule projects with an explicit, described non-hex deliverable."""
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from importlib import import_module

here = Path(__file__).parent
native = import_module("171944_ulule_tags")
protect = re.compile(
    r"\b(?:jeu[x]?|game\w*|role[ -]?play\w*|r[ôo]les?|ludique|interacti\w*|"
    r"cartograph\w*|cartes?|maps?|hex\w*|rpg|r[èe]gles|ttrpg|dragons?|"
    r"donjons?|escape|figurines?|livre.jeu|m[eé]di[eé]val.fantastique|wargame)\b", re.I
)

# Phrases identify the object or activity being funded, even if the title is only a proper name.
# The corroboration is a substantive domain detail outside the defining phrase or a specific named
# subcategory consistent with the literal pitch.
FORMATS = [
    ("recorded_or_performed_music",
     r"\b(?:album|disque|vinyle|disque compact|33.tours|45.tours|clip musical)\b",
     r"pré.commandes?|mixage|mast[eé]ring|pressage|prochainement dans les bacs|"
     r"autoprodu\w*|enregistr[ée]\w*|enregistrements?|studio d.enregistrement|"
     r"mix[ée]|masteris[ée]|composition\w*|reprises? musicales?|"
     r"chansons originales|\d+ titres|tourn[ée]e musicale|"
     r"guitare|piano|quatuor|orchestre|chœur|chorale|trompett\w*|"
     r"musique de chambre|pianiste|chant lyrique|basse [ée]lectrique|"
     r"folk|jazz|rock|soul|rap fran[çc]ais|m[ée]tal symphonique|musiques? traditionnelles?",
     set()),
    ("specific_static_printed_or_photographic_subject",
     r"\b(?:livre de cuisine|livre de recettes|roman historique|roman d.amour|"
     r"carnet de voyage|cahier de coloriage|recueil de po[èe]mes|"
     r"livre de photographies|livre.photo|album photo|revue de po[ée]sie|"
     r"bande dessin[ée]e humoristique|livre de t[ée]moignages|livre d.art|"
     r"catalogue d.exposition|exposition photo|exposition photographique)\b",
     r"t[ée]moign\w*|[ée]dit\w*|photos?|photo[ -]?reportage|"
     r"publi\w*|dessin\w*|impression|photograph\w*|enfants|"
     r"illustr\w*|cuisin\w*|[ée]cri\w*|autobiograph\w*|"
     r"lecteurs?|auteur\w*|portraits?|recettes?|atelier|galerie|"
     r"po[èe]m\w*|po[ée]sie|tirage|exemplaires?|vernissage|chapitres?|pages",
     set()),
    ("filmed_project_or_event_with_named_work",
     r"\b(?:court.m[ée]trage|long.m[ée]trage|podcast|film d.animation|"
     r"film documentaire|mini.s[ée]rie|spectacle vivant|festival de film|"
     r"s[ée]rie audio|festival de musique|festival de th[ée][âa]tre)\b",
     r"teaser|[ée]pisodes?|film\w*|sc[eé]nar\w*|casting|com[ée]dien\w*|"
     r"tournage|acteur\w*|r[ée]alitrice|r[ée]alisatrice|d[ée]cors|"
     r"projection|montage|cin[ée]ma|microphones?|audio|"
     r"cin[ée]math[èe]que|pr[ée]parer les costumes|programmation|"
     r"t[ée]moign\w*|cam[ée]ras?",
     set()),
    ("explicit_live_event",
     r"\b(?:programmation musicale|chorale associative|concert caritatif|"
     r"concert solidaire|tourn[ée]e de concerts?|spectacle itin[ée]rant|"
     r"festival de danse|festival du film|journ[ée]e de la danse|"
     r"r[ée]cital de piano|concert symphonique|op[ée]ra contemporain)\b",
     r"sc[èe]ne|danseur\w*|chor[ée]graphi\w*|billets?|billetterie|"
     r"lieu culturel|danse|entr[ée]es|festival|acteurs?|musiques?|"
     r"repr[ée]sentations?|com[ée]diens?|spectateurs?|programmation",
     set()),
]
RULES = [(name, re.compile(purpose + r"\b", re.I), re.compile(r"\b(?:" + detail + r")\b", re.I), tags)
         for name,purpose,detail,tags in FORMATS]

def text(row, field):
    return native.localized(row,field) or ""

def scan():
    folder = here
    old_legacy = json.loads((folder.parent / "0924-ulule-historical-id-registry.json").read_text())
    known = set(json.loads((folder / "1917-final-ulule-known.json").read_text()))
    known.update(r["native_id"] for r in json.loads(
        (folder / "r4-ulule-explicit-candidates.json").read_text()) if r["title"].casefold().strip() != "publier un livre en auto-edition")
    known.update(r["native_id"] for r in json.loads(
        (folder / "r4-ulule-specific-candidates.json").read_text()))
    later = folder / "r4-recent-ulule-already-decided.json"
    if later.exists():
        known.update(json.loads(later.read_text()))
    known.update(int(row["project_media_namespace_id"]) for row in old_legacy
                 if str(row.get("project_media_namespace_id","")).isdigit())
    legacy_routes = {row.get("native_route") for row in old_legacy}
    identities = defaultdict(list)
    slugs = defaultdict(set)
    signatures = defaultdict(set)
    for path in sorted(folder.glob("ulule-tag-*-offsets-*.json.gz")):
        with gzip.open(path,"rt") as source:
            pages = json.load(source)
        for page in pages:
            for row in page["projects"]:
                identities[row["id"]].append((path.name,page,row))
                slugs[row.get("slug")].add(row["id"])
                sig = native.signature(row)
                if all(sig):
                    signatures[sig].add(row["id"])
    decisions, population_open = [], Counter()
    for key, observations in identities.items():
        name,page,row = observations[0]
        dt, slug, canonical = row.get("date_start"),row.get("slug"),row.get("absolute_url")
        if (key in known or slug in legacy_routes or not slug or not canonical or not dt
            or not "2010-01-01" <= dt < "2026-12-04" or not row.get("finished")
            or urlsplit(canonical).path.strip("/") != slug or len(slugs[slug]) != 1
            or len(signatures[native.signature(row)]) > 1):
            continue
        if any((o.get("date_start"),o.get("slug")) != (dt,slug) for _,_,o in observations):
            continue
        title, pitch = text(row,"name"),text(row,"subtitle")
        if not title or not pitch:
            continue
        population_open[int(dt[:4])] += 1
        all_variants = " ".join(v for _,_,o in observations for k,v in o.items()
                                if k.startswith(("name_","subtitle_")) and isinstance(v,str))
        if protect.search(all_variants) or native.GAME_GUARD.search(all_variants) or native.VISUAL_HOLD.search(title + " " + pitch):
            continue
        for rule, purpose, corroborate, tags in RULES:
            source = title + " " + pitch
            match = purpose.search(source)
            if not match:
                continue
            rest = source[:match.start()] + " " + source[match.end():]
            generic = {"album", "livre", "roman", "film", "spectacle", "public", "lieu", "lieux",
                       "ferme", "brasserie", "financement", "remplacement", "solidaire"}
            if rule == "recorded_or_performed_music" and row.get("tag") != "music":
                continue
            additional = next((detail for detail in corroborate.finditer(rest)
                               if detail.group().casefold() not in generic), None)
            if not additional and row.get("tag") not in tags:
                continue
            decisions.append({
                "platform":"Ulule","native_id":key,"title":title,"pitch":pitch,
                "canonical_url":canonical,"launch_utc":dt,"launch_year":int(dt[:4]),
                "status":"excluded","rule_id":rule,"source_url":page["source_url"],
                "source_locator":{"archived_file":name,"offset":page["meta"]["offset"],"native_id":key,"fields":["name_<lang>","subtitle_<lang>","date_start","absolute_url","tag"]},
                "evidence_terms":[match.group(),additional.group() if additional else row["tag"]],
                "basis":f"The creator names an explicit non-game funding commitment ({match.group()}) and a corroborating subject, production detail or consistent named archive subcategory.",
            })
            break
    decisions.sort(key=lambda r:(r["rule_id"],r["launch_year"],r["native_id"]))
    (folder/"r4-ulule-cultural-candidates.json").write_text(json.dumps(decisions,ensure_ascii=False))
    print("open_dated_with_title_and_pitch",sum(population_open.values()),dict(sorted(population_open.items())))
    print("candidate_verdicts",len(decisions),Counter(r["rule_id"] for r in decisions))

if __name__ == "__main__":
    scan()
