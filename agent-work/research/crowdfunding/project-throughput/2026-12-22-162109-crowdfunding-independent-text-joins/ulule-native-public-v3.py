"""Review previously unresolved Ulule records with an explicit offer and separate identifying detail."""
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from ulule_native_public_v2 import GAME_GUARD, VISUAL_HOLD, identity, normalize, parse_page, root, source

SPECS = [
    ("recording_or_record_release", ("music",), r"\b(?:nouvel(?:le)?|premi(?:er|ère)|deuxième|troisième|second|quatrième|dernier|notre|mon|son)\s+(?:album|ep|single|disque)\b", r"\b(?:rock|jazz|piano|pop|électro(?:nique)?|chant|musiqu\w+|groupe|chanson\w*|concert\w*|folk|metal|vinyle|studio|sortie|instrument\w*|titre[s]?|pressage|mixage|artiste\w*|écrit\w*|compos\w*|orchestre|trio|duo|tracks?|tournée|batterie|guitare|rap|soul|enregistr\w*)\b"),
    ("identified_venue_in_operation", ("spaces","craft-food","fashion-design","other","food","charities-citizen"), r"\b(?:restaurant|salon de thé|épicerie|crêperie|boulangerie|pâtisserie|food[ -]truck|café[ -]céramique|boutique de fleurs|café associatif|pizzeria|microbrasserie|fromagerie|bar à vins?)\b", r"\b(?:ouverture|ouvrir|install\w+|am[ée]nag\w+|local|atelier|travaux|pr[ée]par\w+|[ée]quip\w+|fait maison|bio|artisana\w+|cuisson|cuir\w+|quartier|\sà [A-ZÉÈÀ][a-zàâéèç]+)\b"),
    ("authored_fixed_book", ("publishing-journalism","bandes-dessinees","childhood-educ","art-photo"), r"\b(?:premier roman|nouveau roman|mon roman|un roman|romantasy|roman noir|roman historique|roman policier|roman jeunesse|roman fantasy|mon manga|bande dessinée|roman graphique|livre de poésie|recueil de nouvelles|recueil de poèmes|livre pour enfants|livre de cuisine|biographie|livre de recettes)\b", r"\b(?:[ée]criv\w+|[ée]crit\w*|autrice|auteur|auteure|tome\s*[1-9]|lect\w+|récit|pages?|illustr\w+|poèmes?|chapitr\w+|impress\w+|imprim\w+|d[ée]dicac\w*|publication|[ée]dition|[ée]diteur|auto[ée]dit\w+|histoire de|hi[sz]toire d[’']une?|enquête|recettes?|autobiograph\w+|parution|livre)\b"),
    ("vehicular_sport_training_or_transport", ("sport","other","charities-citizen","spaces"), r"\b(?:4l trophy|rallye automobile|rallye des gazelles|rallye aïcha|mini transat|transatlantique à la voile|marathon|ultra[- ]trail|championnat de France|championnats d[’']Europe|championnat[s]? du monde)\b", r"\b(?:dossards?|équipa\w+|courir|courses?|kilomètres?|\d+\s*km|qualification|qualification[s]?|athlèt\w+|partici\w+|sporti\w+|rallye|but humanitaire|équipe|crampons|bateau|skipper|voilier|frais d[’']inscription|prépar\w+)\b"),
    ("defined_real_world_care_and_social_action", ("charities-citizen","sante-bien-etre","childhood-educ","other","spaces","environment"), r"\b(?:stérilisation|campagne de st[ée]rilisation|soins v[ée]t[ée]rinaires|refuge pour (?:les )?(?:animaux|chiens|chats)|repas solidaires?|maraude[s]?|banque alimentaire|épicerie solidaire|colis alimentaires?|centre vétérinaire|toiture (?:de l[’']église|du refuge)|rénovation d[’']une? (?:chapelle|église)|restauration de l[’']église)\b", r"\b(?:nourri\w+|adopt\w+|animaux|chiens?|chats?|association|travaux|patrimoine|bénévol\w+|quartier|distribution|prix|urgence|frai[sx]|matériel|familles?|personnes?|achat|soins?|sauver)\b"),
    ("named_physical_textile_and_craft_material", ("fashion-design","craft-food","art-photo","sport","other"), r"\b(?:collection de vêtements|pull en laine|sweats?|hoodie[s]?|t[ -]?shirts?|casquette[s]?|chaussette[s]?|sacs? à dos|vestes?|bottes?|céramiques?|mug[s]? en grès|bague[s]? en argent|bougies?|cire de soja|gamme de savons?)\b", r"\b(?:argent massif|cuir|lin|laine|coton|impression|brod\w+|artisan\w+|accessoire[s]?|atelier|fabriqu\w+|recycl\w+|tiss\w+|textile|fait main|made in france|teint\w+|illustr\w+|exemplaires?|grès|porcelaine|moules?|précommande[s]?|senteurs?|cire végétale|collection)\b"),
    ("named_screen_or_stage_work", ("movies","creation-de-contenus","performing-arts","music","art-photo"), r"\b(?:court[ -]?métrage|long[ -]?métrage|documentaire|film d[’']animation|spectacle de danse|spectacle de cirque|pièce de théâtre|cortometraggio|cortometraje|película documental)\b", r"\b(?:tournage|acteur\w*|réalis\w+|financ\w+|monter|montage|sc[ée]n\w+|projection|caméra|festival|danseur\w*|com[ée]dien\w*|musiciens?|théâtre|échassiers?|chorégraph\w*|cortometraggio|dirett\w+|riprese|rodaje|actrices?|prod[uó]\w*)\b"),
]
SPECS = [(name, tags, re.compile(offer,re.I), re.compile(proof,re.I)) for name,tags,offer,proof in SPECS]
BROAD_HOLD = re.compile(r"\b(?:kit d[’']aventure|fantasy[ -]rpg|règles de|roleplay\w*|hex(?:es|grid)?\b|monde ouvert|game design|plateau de jeu|gamemaster|game master|jdr|d[&+]d|campagne de jeu|map pack|création de (?:mondes?|cartes?)|role[ -]playing|tabletop|décors modulaires|jeu d[’']exploration|cartes de r[ée]gions?)\b", re.I)

def detect(title, pitch, tag):
    raw = title + " " + pitch
    if len(pitch) < 14 or not title or any(g.search(raw) for g in (GAME_GUARD,VISUAL_HOLD,BROAD_HOLD)):
        return None
    for name,tags,spec,detail in SPECS:
        if tag not in tags:
            continue
        found = spec.search(raw)
        if found and (extra := detail.search(raw[:found.start()] + " " + raw[found.end():])):
            return name, f"Creator names the funded offer ({found.group()}) and states a separate identifying detail ({extra.group()})."
    return None

def main():
    known = set(json.loads((root / "current-reviewed-ids.json").read_text())["Ulule"])
    previous = json.loads((root.parent / "0924-ulule-historical-id-registry.json").read_text())
    known.update(int(row["project_media_namespace_id"]) for row in previous if str(row.get("project_media_namespace_id")).isdigit())
    known_routes = {row["native_route"] for row in previous if row.get("native_route")}
    pages = list(parse_page(Path("/workspace/shared").glob("ulule-public-catalogue-2026-12-22-offset*.json")))
    ids = defaultdict(list)
    routes = defaultdict(set)
    signatures = defaultdict(set)
    for page in pages:
        for i in page["projects"]:
            ids[i["id"]].append((page["meta"]["offset"],i))
            routes[i.get("slug")].add(i["id"])
            key = normalize(i.get("title") or ""), normalize(i.get("subtitle") or "")
            if all(key):
                signatures[key].add(i["id"])

    out = []
    audit = {}
    years = Counter()
    held = Counter()
    for nid, entries in sorted(ids.items(), key=lambda x:x[1][0][0]):
        offset, i = entries[0]
        day = i.get("date_start")
        if not (day and "2010-01-01" <= day < "2026-12-04"):
            held["outside_scope_or_no_original_start"] += 1
            continue
        year = datetime.fromisoformat(day).year
        years[year] += 1
        slug = i.get("slug")
        title, pitch = i.get("title") or "", i.get("subtitle") or ""
        if nid in known or slug in known_routes:
            held["earlier_decision"] += 1
            continue
        if not i["finished"] or not slug or urlsplit(i.get("absolute_url") or "").path.rstrip("/").rsplit("/",1)[-1] != slug or len(routes[slug]) > 1 or len({identity(x) for _,x in entries}) > 1 or len(signatures[(normalize(title),normalize(pitch))]) > 1:
            held["conflicting_identity_or_outcome"] += 1
            continue
        hit = detect(title,pitch,i.get("tag"))
        if not hit:
            held["independent_offer_or_relevance_unresolved"] += 1
            continue
        rule,basis = hit
        audit[nid] = [title,pitch]
        out.append(dict(platform="Ulule",native_id=nid,title=title,canonical_url=i["absolute_url"],source_url=source(offset),source_locator={"offset":offset,"native_campaign_id":nid,"fields":["name_<lang>","subtitle_<lang>","date_start","absolute_url"]},launch_utc=day,launch_year=year,archived_category=i.get("tag"),outcome_as_reported="finished (public search ended)",status="E:ulule_original_pitch_v3_"+rule,basis=basis))
    (root/"ulule-v3-results.json").write_text(json.dumps({"rows":out,"audit":audit,"inventory_by_start_year":years,"holds":held},ensure_ascii=False))
    print(len(out),years,held,Counter(row["status"] for row in out))

if __name__ == "__main__":
    main()
