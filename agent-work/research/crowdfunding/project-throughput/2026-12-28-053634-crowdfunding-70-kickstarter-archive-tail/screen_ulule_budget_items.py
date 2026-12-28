"""Resolve a saved Ulule launch from an explicit production budget and corroborating original text."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

import reconcile
from budget_purpose import plain, RISK, BROAD_RISK
from ulule_declared_work import MIXED

# The first expression identifies the actual budget item. The second independently
# states the type of deliverable in the author's description. A topical noun alone
# and a category label are insufficient.
RULES = {
    "fixed_audiovisual_production": (
        r"(?:\d{1,2}\s*jours? (?:de |du )?tournage|(?:frais|budget|journees?|materiel) (?:de|du|pour le) tournage|location (?:d[' ]une?|de la|de) camera|(?:financer|financement de) (?:notre |ce |mon |un |le )?(?:court.metrage|long.metrage|film documentaire)|(?:montage|etalonnage|mixage) (?:du|de notre) (?:court.metrage|film))",
        r"court.metrage|long.metrage|film de fiction|film documentaire|mini.serie|web.serie|serie documentaire",
        r"synopsis|realisa\w+|tournage|monteur|camera|comediens?|actrices?|projection"),
    "independent_recording_release": (
        r"(?:pressage|fabrication|tirage) (?:physique )?(?:de |du |des |d[' ]|[\d ]+\s*){0,3}(?:vinyles?|cd|disques?|albums?)|(?:heures?|jours?) (?:en studio|de studio) (?:d.enregistrement)?|(?:studio|seances?) d.enregistrement|mixage et masteri\w+",
        r"album|disque vinyle|ep\b|cd\b|enregist\w+ (?:nos|mes|les) (?:chansons?|titres?)",
        r"musiciens?|morceaux|chansons?|sur scene|chanteu\w*|composit\w*|enregistr\w+"),
    "printed_reading_release": (
        r"(?:impression|frais d.impression|imprimer|premier tirage) (?:de |du |des |d[' ]|notre |mon |un |une |le |la |[\d ]+\s*){0,4}(?:livres?|bd\b|bandes? dessinees?|romans?|magazines?|revues?|recueils?|ouvrages?|exemplaires?)|papier et reliure",
        r"livre|bande dessinee|roman|edition papier|revue|magazine|recueil|illustrations? de l.album",
        r"manuscrit|exemplaires?|lecteurs?|pages?|format papier|impression|sortie de l.album|tomes?"),
    "specific_stage_production": (
        r"(?:location (?:du|d.un|de la) theatre|cachets? (?:des|pour les) comedien\w*|(?:temps|heures?|frais|jours?) de repetitions?|construction (?:du|des) decors? du spectacle|billetterie du spectacle|regie (?:son et lumiere|du spectacle))",
        r"representations? theatra\w+|comedie musicale|piece de theatre|spectacle(?: vivant)?|concerts?",
        r"artistes?|comedien\w*|spectateurs?|public|mise en scene|billetterie|scenes?|troupes?|instrument\w*"),
    "physical_school_building_or_supplies": (
        r"(?:construire|construction|fondations|rehabilitation) (?:pour |de |d.une |de la |du |d.un |des |l.){0,3}(?:ecole|salles? de classe)|(?:doter|achat|acheter|distribution|distribuer|fournir) .{0,42}(?:fournitures|materiels?|manuels?) scolaires?",
        r"eleves?|ecoles?|instituteurs?|classe primaire|classe d.examen",
        r"enseignement|certificat|classe|education|instituteurs?|scolarite|scolaires?|enfants?|apprend\w+"),
    "living_animal_care_service": (
        r"(?:sterilisation|vaccination|identification) (?:des|de nos|de ces|de) (?:chats?|chiens?|chatons?|animaux)|frais (?:de|du) veterinaire|(?:achat|acheter|budget) (?:de |des |d[' ]){0,2}(?:croquettes|litiere|fourrage)",
        r"chats?|chiens?|animaux|refuge|association de protection animale",
        r"adopt\w+|sterilis\w+|veterinaire|pensions?|nourriture|nourrir|soins?|refuge"),
    "physical_sports_trip": (
        r"(?:frais (?:de transport|de deplacement|d.inscription)|acheter (?:nos |des )?(?:billets de train|billets d.avion|dossards?))",
        r"(?:championnat|competition|tournoi) (?:de |du |d[' ])(?:basketball|basket|handball|volley|roller derby|football|natation|escalade|judo|triathlon)|(?:marathon|triathlon|pelerinage) (?:de |du |d[' ])",
        r"entraine\w*|athletes?|coureur\w*|sportif\w*|epreuves?|kilometres?|club|equipage"),
    "actual_exhibition_expense": (
        r"(?:impression|tirages?|encadrement) (?:de |des |d[' ]|nos |mes |\d+ ){0,4}(?:photographies|toiles|tableaux|oeuvres|cliches)|(?:location|amenagement) (?:de la |d.une )?(?:galerie d.art|salle d.exposition)|accrochage des (?:oeuvres|tableaux|photographies)",
        r"exposition|vernissage|galerie|exposer",
        r"photograph\w+|tableaux|peinture|toiles|sculpt\w+|musee|dessins?"),
    "factual_nongame_website": (
        r"(?:refonte|creation|realisation|developpement) (?:du |de notre |de ce |d.un |de mon |d.une )?(?:site internet|site web|site (?:d.information|de vente))",
        r"site (?:web|internet)|application (?:web|mobile)|boutique en ligne",
        r"(?:inscription|adherents?|mise en ligne|plateforme (?:de dons|d.information)|chaine d.achat|calendrier des evenements|mettre en relation|repertoire|site vitrine)"),
}
RULES.update({
    "tangible_cosmetic_product_production": (
        r"(?:production|fabrication|conditionnement) (?:de |des |d'|nos |mes |les |de nos ){0,3}(?:parfums?|savons?|bougies parfumees?|cosmetiques?|cremes? hydratantes?)|achat (?:de|des) flacons?",
        r"parfumerie|eau de parfum|parfums?|savon|hydratant|cosmetiques?",
        r"flacons?|savonnerie|savon|parfum|huiles essentielles|alcool|maceration|saponifi\w+|cosmetiques?"),
    "physical_archaeological_fieldwork": (
        r"(?:salaires?|remuneration) des techniciens? de fouilles?|location (?:de|du) materiel de fouilles?|analyses? [^.!?]{0,40}carbone.14",
        r"archeologi\w+|chantiers? de fouilles?|sites? de fouilles?|techniciens? de fouilles?",
        r"chantier|terrain|carbone|stratigraph\w+|ceramiqu\w+|fouilles?|missions?"),
    "published_book_spanish": (
        r"(?:edicion|publicacion|impresion|tirada) (?:del |de la |de nuestro |de mi |de |[\d ]+ ){1,3}(?:libros?|novelas?|ejemplares?|poemarios?|comics?)",
        r"novel[ao]\w*|libros?|comics?|cuento infantil|poemario",
        r"paginas?|ejemplares?|impresion|lectores?|autores?|portada|edicion|editorial"),
    "fixed_audiovisual_production_italian": (
        r"(?:costi|spese|preventivo) (?:di|per le|delle|del|della) (?:riprese|montaggio|produzione video)|(?:noleggio|affitto) (?:di |del |delle )?(?:telecamere|attrezzatura per le riprese)",
        r"cortometraggio|lungometraggio|film documentario|film d.animazione",
        r"sceneggiatura|regista|riprese|attor\w*|montaggio|proiezion\w*|produzione"),
    "independent_recording_release_italian": (
        r"(?:studio|sale?|sessioni) di registrazione|stampa (?:di |dei |del )?(?:cd|vinili|album)|duplicazione (?:dei |del )?cd",
        r"album|disco|brani|madrigali|cd di|ep\b",
        r"musicisti|registrazion\w+|composizion\w+|musical\w+|musica|brani|canto"),
    "public_exhibition_dutch": (
        r"(?:afdrukken|drukken|inlijsten) (?:van |de |onze |mijn ){0,2}(?:foto's|fotografie|schilderijen)|huur (?:van |voor )?(?:de |een )?(?:expositieruimte|kunstgalerie)",
        r"fototentoonstelling|tentoonstelling|vernissage|kunstgalerie|expositie",
        r"fotografi\w+|schilderij\w*|beeldend|tentoonstelling|bezoekers|afdrukken"),
})
RULES = {label: tuple(re.compile(r"\b(?:" + pat + r")\b", re.I) for pat in parts)
         for label, parts in RULES.items()}
OTHER_OFFER = re.compile(r"(?i)\b(?:jeu[x]? (?:vid[eé]o|interactif|de strat[eé]gie|de cartes|de soci[eé]t[eé])|[eé]dition interactive|jeu de plateau|"
                         r"roleplay\w*|donjons?|cartograph\w*|ludoth[eè]que|murder party|escape room|escape game|"
                         r"tabletop|making a game|bonus (?:game|jeu)|livre dont vous [eê]tes|application ludique)\b")
FUNDING = re.compile(r"(?i)\b(?:financ\w*|budget\w*|frais|collecte|palier|depense\w*|cout\w*|fonds|argent|contribu\w*|investi\w*|financia\w*|recaud\w*|aportaci\w*|fondi|spese|finanziamento|contribut\w*|begroting|bedrag|steun|\d+\s*(?:eur\w*|€))")

def normalize(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text.casefold())
                   if not unicodedata.combining(c)).replace("’", "'")

def identify(row):
    story = plain(row.get("project_description") or row.get("campaign_description") or "")
    uses = plain(row.get("project_uses") or row.get("campaign_uses") or "")
    rewards = " ".join(str(x.get("description") or "") for x in row.get("public_reward_descriptions") or [])
    headline = " ".join((row.get("title") or "", row.get("pitch") or "", story))
    full = " ".join((headline, uses, rewards))
    if any(rx.search(full) for rx in (RISK, BROAD_RISK, MIXED, OTHER_OFFER)):
        return None, True
    medium, budget = normalize(headline), normalize(uses)
    if len(story) < 140 or len(uses) < 45 or not FUNDING.search(budget):
        return None, False
    matches = []
    for label, (spend, object_type, operation) in RULES.items():
        amount = spend.search(budget)
        target = object_type.search(medium)
        if not (amount and target and operation.search(normalize(story))):
            continue
        matches.append((label, amount, target))
    if len(matches) != 1:
        return None, False
    label, amount, target = matches[0]
    # The normalized excerpts and original linked fields reproduce the rule.
    return {"rule":"original_budget_item_"+label,
            "original_scope_anchor":re.sub(r"https?://[^\s]+", "[source link omitted]", medium[max(0,target.start()-58):target.end()+85]),
            "original_budget_witness":re.sub(r"https?://[^\s]+", "[source link omitted]", budget[max(0,amount.start()-65):amount.end()+85])}, False

def main(repo, prev, out, paths):
    _, reviewed = reconcile.replay(repo, prev)
    choices, route_and_day, guards = {}, {}, set()
    seen = set()
    metric = Counter()
    sources = []
    for path in paths:
        sources.append({"source_frame":str(path),"sha256":sha256(path.read_bytes()).hexdigest()})
        for i, line in enumerate(path.open(), 1):
            row = json.loads(line)
            if row.get("status") != "retrieved" or not all(row.get(x) for x in ("native_id","canonical_url","launch_utc")):
                continue
            row["platform"] = "Ulule"
            k, url = reconcile.record_identity(row, path)
            if k in reviewed:
                continue
            seen.add(k)
            witness = reconcile.route(k, url), row["launch_utc"][:10]
            if route_and_day.setdefault(k, witness) != witness:
                guards.add(k)
                continue
            result, risk = identify(row)
            if risk:
                guards.add(k)
            if not result:
                continue
            prior = choices.get(k)
            if prior and result["rule"] != prior["rule"]:
                guards.add(k)
                continue
            if not prior:
                fields = ("platform","native_id","canonical_url","launch_utc","title","body_hash","body_sha256","source_url","source_fields")
                choices[k] = {key:row[key] for key in fields if key in row} | result | {
                    "source_frame":str(path),"source_frame_row":i,
                    "status":"excluded_verified_original_funded_offer"}
    batches = defaultdict(list)
    with (out/"ulule-budget-candidates.ndjson").open("w") as stream:
        for k,r in choices.items():
            if k not in guards:
                batches[r["rule"]].append(r)
                print(json.dumps(r, ensure_ascii=False), file=stream)
    rng = random.Random(1601)
    audit = {"sources":sources,"unreviewed_original_ids":len(seen),"conflicts_or_mixed_scope":len(guards),
             "candidate_counts":{k:len(v) for k,v in batches.items()},
             "review_sample":{k:rng.sample(v,min(15,len(v))) for k,v in batches.items()}}
    (out/"ulule-budget-screen-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k not in ("sources","review_sample")})
    
if __name__ == "__main__":
    main(*(Path(x) for x in sys.argv[1:4]), [Path(x) for x in sys.argv[4:]])
