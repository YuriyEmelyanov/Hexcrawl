"""Review previously unresolved Ulule records with an explicit offer and separate identifying detail."""
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from ulule_native_public_v2 import GAME_GUARD, VISUAL_HOLD, identity, normalize, parse_page, root, source

SPECS = [
   ("signed_art_print_or_photo_record",("art-photo","publishing-journalism","bandes-dessinees","fashion-design","craft-food"),r"\b(?:sérigraphie[s]?|linogravure[s]?|tirages? photographiques?|tirages? d[’']art|calendrier illustré|calendrier de l[’']avent|affiches? illustrées?|fanzine photographique|photobook|book of photographs|photo exhibition)\b",r"\b(?:signé\w*|numérot\w+|artisan\w+|imprim\w+|papier|encre|photograph\w+|œuvres?|exemplaires?|vernissage|édition|gravé\w*|gravure\w*|illustr\w+|jusqu[’']au|décembre|taille|portrait\w*|photos?|dessin\w+|tirage|galerie)\b"),
   ("humanitarian_school_clinic_or_animal_funding",("charities-citizen","sante-bien-etre","childhood-educ","other","environment","spaces"),r"\b(?:fournitures scolaires|matériel scolaire|accès à l[’']eau potable|puits d[’']eau|panneaux solaires|centre de soins|opération chirurgicale|frais médicaux|repas pour les sans.abri|nourrir les chats|vacciner les chats|nourriture pour les chiens|stériliser les chats|secours populaire|protection civile|reconstruction d[’']une maison|fauteuil roulant|prothèse de jambe|vélo adapté)\b",r"\b(?:enfants?|familles?|bénévol\w+|solidarit\w*|sanitair\w+|orphelin\w+|écoles?|village[s]?|hôpital|animaux|refuge|handicap|lutte|consultation|opération|salari\w*|adoption|soins?|tunnel|se déplacer|dépenses?|collecte|achat|équipement|reconstru\w*)\b"),
   ("specific_restoration_or_retreat",("charities-citizen","spaces","environment","art-photo","performing-arts","other"),r"\b(?:restauration|réfection|rénovation|réhabilitation|réparation|aménagement|isolation)\b",r"\b(?:église|clocher|vitrail|toiture|chauffage|presbytère|abbaye|salle de danse|salle de spectacle|ancienne école|lavoir|cuisine professionnelle|atelier municipal|orgue|ardoises|atelier partagé|salle de répétition|lieu de culte|façade|presbytère|gymnase|garage à vélos|maison de quartier)\b"),
   ("ordinary_food_cosmetics_and_textiles",("craft-food","fashion-design","sante-bien-etre","other","sport","art-photo"),r"\b(?:chocolats? artisan\w+|tablettes? de chocolat|miel de|soins cosmétiques|cosmétiques solides|parfum[s]? naturel[s]?|soins pour la peau|infusions bio|thé bio|grains de café|vin rouge|vin blanc|huile d[’']olive|fabrication de cidre|liqueur[s]? artisan\w*|linge de lit|pyjama[s]?|tote.bag[s]?|baskets? en|chaussures?|après.shampooing|savons? saponifi\w+|manteaux?|porte.bébé|sous.vêtements?|hortensias?|porte.monnaie)\b",r"\b(?:cuir|gore.tex|lin|laine|coton|fibres?|naturel\w*|recycl\w+|atelier|fabriqu\w+|textile|fait main|made in france|naturellement|vegan|agricultur\w*|sans gluten|biologiqu\w+|ar[ôo]mes?|betterave[s]?|ingrédients?|saveurs?|cal\w+ories?|fruits?|raisins?|domaine|céramiques?|solides?)\b"),
   ("creator_explains_film_subject",("movies","film","creation-de-contenus","performing-arts","art-photo"),r"\b(?:un documentaire|notre documentaire|film documentaire|court[ -]?métrage|long[ -]?métrage|film indépendant|film étudiant|film de fin d[’']études|docu.série)\b",r"\b(?:un portrait|un film de|projet de|produit par|de fiction|premier film|équipe|montage|filmer|tourn\w+|produire|production|se déroule|raconte|documentaire sur|sujet|portrait|santé|la mémoire de|hommage|institution|cinéma|écrit et|écrit par|sc[ée]nari\w+|réalis\w+|festival|Nikon)\b"),
   ("cultural_concert_or_dance_venue",("performing-arts","music","art-photo","spaces","charities-citizen"),r"\b(?:festival de musique|festival de jazz|festival de théâtre|spectacle vivant|festival de photographie|expo photo|concert de jazz|salle de concert|opéra rock|spectacle immersif|troupe de théâtre|danse théâtre)\b",r"\b(?:programmation|[éè]dition|chorégraph\w*|représentation\w*|public|bénévol\w+|ballet|spectacle|instrument\w*|sur sc[èe]ne|acteurs?|comédien\w*|orchestre|danseurs?|artistes?|collectif|billet[s]?|soirée|scène|compagnie)\b"),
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
        out.append(dict(platform="Ulule",native_id=nid,title=title,canonical_url=i["absolute_url"],source_url=source(offset),source_locator={"offset":offset,"native_campaign_id":nid,"fields":["name_<lang>","subtitle_<lang>","date_start","absolute_url"]},launch_utc=day,launch_year=year,archived_category=i.get("tag"),outcome_as_reported="finished (public search ended)",status="E:ulule_original_pitch_v4_"+rule,basis=basis))
    (root/"ulule-v4-results.json").write_text(json.dumps({"rows":out,"audit":audit,"inventory_by_start_year":years,"holds":held},ensure_ascii=False))
    print(len(out),years,held,Counter(row["status"] for row in out))

if __name__ == "__main__":
    main()
