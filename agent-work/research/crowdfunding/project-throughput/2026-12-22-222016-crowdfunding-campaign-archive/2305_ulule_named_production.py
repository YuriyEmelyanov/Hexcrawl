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
    ("named_musical_release",
     r"\b(?:(?:nouvel|nouveau|nouvelle|second|deuxième|dernier|deuxi[èe]me|prochain) (?:album|ep|cd|vinyle|disque|single)|"
     r"album (?:[àa] para[îi]tre|[àa] sortir|en pr[ée]commande|enregistr[ée]|musical)|"
     r"(?:pressage|fabrication|pr[ée]vente|sortie|enregistrement|mixage|mastering) (?:de |du |d.un )?(?:cd|ep|vinyle|single)|"
     r"premier (?:disque|CD|single|vinyle)|[1-9][0-9]? titres sur (?:vinyle|CD)|ep de [2-9] titres)\b",
     r"piano|guitare|musique|concert\w*|chanson\w*|studio|musicien\w*|"
     r"rock|folk|classique|fanfare|beat[ -]maker|chanteu\w*|reggae|jazz|album|vinyle|"
     r"maquett\w*|single|pressage|mixage|titre[s]?|autoprodu\w*|styles?",
     {"music"}),
    ("real_world_competition_or_team_trip",
     r"\b(?:4l[ -]trophy|europ.raid|troph[ée]e roses des sables|"
     r"marathon des sables|bab el raid|cap f[ée]mina|"
     r"(?:inscription|participer|d[ée]part|participation) (?:[àa] |au |aux )"
     r"(?:marathon|trail|championnat[s]?|raids? humanitaires?|jeux olympiques)|"
     r"(?:championnats?|coupes?) (?:du monde|d.europe|de France) (?:de|d.) (?:rugby|kayak|natation|tennis|karat[ée]|danse|football))\b",
     r"course|course automobile|comp[ée]tition|[ée]quipage|licenci[ée]s?|sports?|"
     r"objectif |frais|[ée]dition|[ée]coliers?|aventure humaine|entra[îi]nement|trail|"
     r"transports?|[ée]tudiant\w*|solidair\w*|raid|[ée]quipe|coureur\w*",
     set()),
    ("author_named_documentary_or_live_performance",
     r"\b(?:film documentaire|court.m[ée]trage de fiction|cin[ée].concert|"
     r"th[ée][âa]tre de marionnettes|spectacle de danse|spectacle musical|"
     r"com[ée]die musicale|spectacle de cirque|portrait documentaire|"
     r"reportage photographique|s[ée]rie documentaire|documentaire sonore)\b",
     r"mise en sc[èe]ne|compagnie|festival|danseur\w*|acteu\w*|tournage|"
     r"r[ée]alis[ée]|t[ée]moignage\w*|montage|[ée]quipe|billetterie|spectateurs?|"
     r"metteur en sc[èe]ne|interviews?|projection\w*|post.production|"
     r"photograph\w*|pi[èe]ce de th[ée][âa]tre|com[ée]dien\w*|vid[ée]os?",
     set()),
    ("physical_community_project",
     r"\b(?:distribution de repas|maraudes? alimentaires?|banque alimentaire|"
     r"r[ée]colte de fournitures? scolaires?|distribution de fournitures? scolaires?|"
     r"fournir du mat[ée]riel scolaire|aide aux sans.abris|"
     r"r[ée]habilitation d.un b[âa]timent|cr[ée]ation d.un jardin partag[ée]|"
     r"protection des animaux abandonn[ée]s|sauvetage de chevaux|refuge pour chiens|"
     r"entretien des sentiers|r[ée]novation de la chapelle|construction d.un puits)\b",
     r"mat[ée]riel|b[âa]timent|enfants|[ée]cole|solidaire|association|b[ée]n[ée]vol\w*|"
     r"handicap|rue|aide|nourriture|famill\w*|communaut[ée]|"
     r"toitures?|restaur\w*|mobili\w*|chantiers?|scolair\w*|v[ée]t[ée]rinaire",
     set()),
    ("specified_manufactured_craft_or_food",
     r"\b(?:savon[s]? saponifi[ée]s? [àa] froid|bi[èe]re[s]? artisanale[s]?|"
     r"chocolat[s]? artisanal(?:aux)?|th[ée]s? [ée]quitable[s]?|bijoux en argent|"
     r"chaussures en cuir|sacs en toile|gourde[s]? r[ée]utilisable[s]?|"
     r"bougies? en cire|carnets? de couture|conciergerie de quartier|"
     r"meubles? en bois|t[ée]eshirts? en coton|t.shirts? en coton)\b",
     r"fabricat\w*|emballag\w*|boutique|vente|cuir|s[ée]rie|v[ée]g[ée]tal\w*|"
     r"artisanal\w*|ingr[ée]dients?|fournisseurs?|confection\w*|bois|recycl\w*|"
     r"faits? main|sans plastiques?|inox|repas|huile|fils?|local\w*|brasse\w*",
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
    (folder/"r4-ulule-specific-candidates.json").write_text(json.dumps(decisions,ensure_ascii=False))
    print("open_dated_with_title_and_pitch",sum(population_open.values()),dict(sorted(population_open.items())))
    print("candidate_verdicts",len(decisions),Counter(r["rule_id"] for r in decisions))

if __name__ == "__main__":
    scan()
