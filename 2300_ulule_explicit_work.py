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
    ("album_production",
     r"\b(?:(?:notre|mon|son|[1-9](?:er|e|ème)|premier|deuxi[èe]me|troisi[èe]me|quatri[èe]me) (?:nouvel )?(?:album|ep)|"
     r"(?:enregistrement|production|sortie|pressage|mixage|financement|mastering) (?:du|de mon|de notre|d.un|de leur) (?:nouvel |premier )?(?:album|ep|cd|vinyle))\b",
     r"musique|concert\w*|chanson\w*|studio|musicien\w*|rock|jazz|piano|guitare|"
     r"album|vinyle|maquett\w*|single|pressage|mixage|titre[s]?|autoprodu\w*|styles?",
     {"music", "musique", "sound"}),
    ("filmed_or_staged_production",
     r"\b(?:(?:financer|r[ée]aliser|produire|tourner|cr[ée]er|monter|financement|production|post.production|tournage|cr[ée]ation) "
     r"(?:(?:de |d[e'’] )?(?:notre|mon|un|une|d.un|d.une|du|de la) )(?:(?:premier|prochain|nouveau) )?"
     r"(?:court.m[ée]trage|long.m[ée]trage|film|spectacle|pi[èe]ce de th[ée][âa]tre|documentaire)|"
     r"(?:notre|mon|son|premier|prochain) (?:premier |prochain )?(?:court.m[ée]trage|long.m[ée]trage|documentaire))\b",
     r"film\w*|montage|r[ée]alis\w*|tournage|cin[ée]ma|sc[ée]nari\w*|"
     r"danse|spectacle|danseur\w*|[ée]quipe|musique|diffus\w*|association|festivals?|"
     r"th[ée][âa]tre|[ée]cri\w*|acteur\w*|com[ée]dien\w*|lieux|publics?|chor[ée]graphi\w*",
     {"stage", "film", "documentary", "short-film", "shortfilm", "feature-film", "theatre-dance"}),
    ("named_printed_work",
     r"\b(?:publier|financer|imprimer|auto.[ée]diter|[ée]diter|pr[ée]commander|publication|"
     r"financement|[ée]dition|auto.[ée]dition|impression|tirage|sortie) "
     r"(?:(?:de |d[e'’] )?(?:mon|ma|notre|un|une|d.un|d.une|du|de la|de son) )"
     r"(?:(?:premier|prochain|nouveau|nouvelle) )?(?:roman\b|bande dessin[ée]e|"
     r"bd\b|recueil de (?:po[èe]mes|nouvelles|po[ée]sie)|livre(?: de recettes| illustr[ée]| de po[ée]sie| photographique)?)",
     r"roman|po[èe]m\w*|po[ée]sie|dessin\w*|illustr\w*|recett\w*|nouvelles|"
     r"lecteur\w*|pages|impri\w*|livre|[ée]dition|auteu\w*|papier|publi\w*|photograph\w*",
     {"comics", "bd", "book", "books", "publishing", "livre"}),
    ("specified_farming_or_local_business",
     r"\b(?:ouvrir|cr[ée]er|installer|d[ée]velopper|soutenir|financer|lancement|cr[ée]ation|relance|installation|ouverture) "
     r"(?:(?:de |d[e'’] )?(?:mon|ma|notre|un|une|d.un|d.une|du|de la) )"
     r"(?:(?:petit|premier|prochain|nouveau|nouvelle) )?(?:"
     r"boulangerie|fromagerie|[ée]picerie|restaurant|brasserie|"
     r"food truck|camion.pizza|savonnerie|ferme|jardin partag[ée]|"
     r"salon de th[ée]|café associatif|caf[ée].librairie|caf[ée].restaurant)\b",
     r"boulangerie|pain|fromag\w*|lait|ferme|agri\w*|maraîch\w*|lieux?|repas|"
     r"bi[èe]res?|[ée]pi\w*|local\w*|habitants?|brasse\w*|cuisine|aliment\w*|plantes|"
     r"producteur\w*|terrains?|potager\w*|miel|quartier|bio|artisan\w*|ind[ée]pendant\w*",
     {"food", "agriculture", "artisanal", "local-food"}),
    ("defined_physical_purchase_or_renovation",
     r"\b(?:achat|acheter|acquisition|construction|r[ée]nov(?:er|ation)|"
     r"r[ée]par(?:er|ation)|restaur(?:er|ation)|am[ée]nag(?:er|ement)|remplac(?:er|ement)) "
     r"(?:(?:de |d[e'’] )?(?:un|une|du|d.un|d.une|des|notre|de la|mes|nos) )"
     r"(?:(?:nouveau|nouvelle|ancien|ancienne) )?(?:"
     r"v[ée]hicule|minibus|camion|remorque|tracteur|v[ée]lo|voiture|"
     r"fauteuil roulant|[ée]quipements? sportifs?|terrain de football|toit|toiture|"
     r"grange|ferme|fournitures? scolaires?|ambulance|cabinet dentaire|voilier|salle de classe)\b",
     r"travaux|remplac\w*|équipement|[ée]cole|enfants|handicap|"
     r"roues?|condui\w*|transports?|trajets?|r[ée]nov\w*|agric\w*|"
     r"financ\w*|physique|pneus|outils?|velo|p[ée]dal\w*|solidaire",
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
    (folder/"r4-ulule-explicit-candidates.json").write_text(json.dumps(decisions,ensure_ascii=False))
    print("open_dated_with_title_and_pitch",sum(population_open.values()),dict(sorted(population_open.items())))
    print("candidate_verdicts",len(decisions),Counter(r["rule_id"] for r in decisions))

if __name__ == "__main__":
    scan()
