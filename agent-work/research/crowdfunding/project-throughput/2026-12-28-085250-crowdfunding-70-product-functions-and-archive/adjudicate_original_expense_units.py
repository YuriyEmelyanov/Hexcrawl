"""Resolve original Ulule activities through a named physical or editorial expense."""
from collections import Counter, defaultdict
from hashlib import file_digest
import html
import json
from pathlib import Path
import random
import re
import sys
from urllib.parse import urlsplit

from adjudicate_retained_creator_stories import MIXED, TABLE, norm, words
from reconcile import record_identity, replay, route

RISK_FR = words(r"jeux? (?:de societe|de plateau|de figurines|de cartes|de role|video)|meneur de jeu|maitre du jeu|"
                r"hexagonal\w*|livres? jeu|livre dont vous etes le heros|campagne jouable|"
                r"cartes de terrain|creation (?:de cartes|d.un monde)|regles du jeu|scenarios? jouables?|"
                r"notre jeu|application ludique|donjons? et dragons|murder party|escape room|"
                r"jeu immersif|fiction interactive|livre interactif|plateforme de jeu|ludotheque|"
                r"miniatures pour le jeu|scenario de jeu")

BUDGET = words(r"financ\w*|achat|acheter|acquisition|couts?|depenses|invest\w*|payer|"
               r"frais|budget|renov\w*|equiper|amenag\w*|installation|equipements?|"
               r"acquerir|prise en charge|somme|location|materiaux|materiel|travaux|"
               r"permettra|servira|nous aider|prendre en charge|participer a|engager|produire|fabrication|"
               r"\d[\d .]+(?:euros?|eur)")

FORMATS = (
    ("specific_premises_for_food", r"boulangerie|patisserie|chocolaterie|epicerie|restaurant|cantine|salon de the|"
     r"cafe associatif|cafe culturel|food truck|brasserie artisanale|microbrasserie|fromagerie",
     r"four (?:a pain|professionnel|a pizza)|petrin|chambre froide|equipement de (?:cuisine|brassage)|"
     r"materiel de (?:brassage|cuisine|patisserie)|mobilier du restaurant|vitrine (?:refrigeree|a patisserie)|"
     r"machine a cafe|autoclave|cuve de brassage|plaque de cuisson|friteuse|camion amenage",
     r"cuisine|produits (?:locaux|bio)|maitre artisan|produits frais|menu|nourriture|"
     r"degustation|local commercial|recettes?|ouvrir nos portes|preparer|clientele"),
    ("actual_farm_and_fishing", r"ferme(?: maraichere| pedagogique)?|exploitation agricole|maraichage|"
     r"elevage de (?:brebis|poules|chevres)|production (?:de legumes|de fruits|de fromage)|apiculture|rucher|verger|"
     r"peche artisanale|maraicher|agriculture biologique|potager",
     r"serre (?:maraichere|agricole)|systeme d.irrigation|tracteur|plants d.arbres|"
     r"ruche\w*|achat de semences|filets de protection|poulailler mobile|filets anti.insecte|"
     r"cheptel|recolteuse|clotures? du troupeau|extracteur a miel|table de culture|navire de peche|"
     r"bateau de peche|filets de peche|terreau|plants de legumes|plants de fruits|verger",
     r"legumes|fruits|semences|arrosage|irrigation|miel|oeufs|abeilles|moisson|recolte|"
     r"culture de|plantations?|fermiers?|cultivateurs?|pecheurs?|bateau|apiculteurs?"),
    ("physical_energy_workshop_renovation", r"renovation (?:du batiment|de la maison|du local|de la salle)|"
     r"transition energetique|energies? renouvelables?|atelier de fabrication|atelier de menuiserie|"
     r"atelier de ceramique|atelier de couture",
     r"chaudiere a bois|isolation thermique|double vitrage|installation electrique|"
     r"panneaux solaires|poele a bois|machine a coudre|four (?:ceramique|de poterie)|"
     r"tour de potier|outils de menuiserie|ponceuse|surjeteuse|machines? a bois|"
     r"metier a tisser|presse de reliure|materiel d.isolation",
     r"travaux|installation|consommation|se chauffer|electricite|plomberie|boiserie|toiture|"
     r"argile|couture|poterie|peinture|fibre|surface|panneaux|tissu|isoler"),
    ("physical_tour_performance", r"tournee (?:theatrale|musicale|de concerts)|orchestre|chorale|"
     r"ballet|op[eé]ra|spectacle (?:de danse|musical|de cirque)|"
     r"compagnie (?:de cirque|de danse|de theatre)|concert (?:de jazz|classique)|cafe theatre",
     r"transport (?:des|de nos) (?:instruments|decors|danseurs|artistes)|"
     r"accordage du piano|location (?:d.un piano|de projecteurs|de la scene)|"
     r"couts? (?:d.eclairage|de sonorisation)|achat (?:de costumes|de materiel de cirque)|"
     r"frais de tourne[eé]e|studio de repetition|construction de la scene",
     r"spectateurs?|salle|scenes?|interpretes?|mise en scene|artistes?|musiciens?|danseurs?|"
     r"billett\w*|public|representation|repetition"),
    ("bounded_civic_printing_or_audio", r"guide touristique|atlas botanique|guide botanique|herbier|"
     r"livre de cuisine|catalogue d.exposition|biographie|revue de poesie|anthologie poetique|"
     r"documentaire sonore|livre audio|concert enregistre",
     r"tirage papier|impression (?:en couleur|en couleurs|offset|en quadrichromie|du catalogue|du guide)|"
     r"traducteurs?|droits photographiques|numerisation des photos|reliure|"
     r"enregistrement des voix|enregistrement (?:de la chorale|du choeur)|"
     r"prise de son|pressage des vinyles|impression de livrets",
     r"illustration|parution|livres?|pages?|format|lecture|distribution|"
     r"auditeurs?|spectacle|studio|enregistrement|poemes?|recettes?"),
    ("community_furnishing_and_nonfiction_records", r"bibliotheque (?:municipale|associative|scolaire)|"
     r"mediatheque|salle de lecture|ludobus communautaire|centre de documentation|"
     r"archives (?:municipales|photographiques)|conservation de documents",
     r"etag[eè]res? pour les livres|mobilier (?:de la bibliotheque|de la mediatheque)|"
     r"achat de rayonnages|fonds documentaires|num[eé]risation (?:de manuscrits|de photographies|d.archives)|"
     r"restauration de documents|restauration de manuscrits|achat de livres",
     r"emprunt|pret de livres|documents|archives|bibliothecaires?|lecture|lecteurs?|eleves?|"
     r"fonds ancien|imprimes|ouvrages|bibliotheque"),
    ("physical_sport_venue_and_competition", r"salon de (?:sport|fitness)|salle (?:d.escalade|de boxe|de sport)|"
     r"ecole (?:de surf|de danse|d.escalade)|tournoi (?:de football|de rugby|de basket)|"
     r"championnat (?:de judo|de boxe|de karate|d.aviron)|piscine|club de plongee",
     r"materiel d.escalade|gants de boxe|tatamis|bouees de securite|combinaisons? de plongee|"
     r"achat (?:de matelas de reception|de filets|de ballons|de maillots)|"
     r"locat\w* (?:du gymnase|de la piscine|du gymnase|d.un tatami|du stade)|"
     r"contrat d.assurance sportive|deplacement des athletes",
     r"competition|entrainement|seances?|sportifs?|athletes?|nageurs?|plongeurs?|"
     r"club|entraineurs?|gymnase|tournoi"),
)
RULES = [(name, tuple(words(term) for term in (activity,expense,detail))) for name,activity,expense,detail in FORMATS]


def clean(value):
    return norm(re.sub(r"<[^>]*>", " ", html.unescape(value or "")))


def examine(record):
    title=clean(record.get("title"))
    pitch=clean(record.get("pitch"))
    story=clean(record.get("campaign_description"))
    uses=clean(record.get("campaign_uses"))
    if len(story)<125 or len(uses)<40:
        return None, "insufficient_original_description_or_budget"
    visible = " ".join((title,pitch,story,uses))
    if TABLE.search(visible) or RISK_FR.search(visible) or MIXED.search(visible):
        return None, "interactive_or_mixed_scope"
    found=[]
    for label,(outlet, expense, detail) in RULES:
        purpose=outlet.search(" ".join((title,pitch,story[:1750])))
        operation=next((m for m in detail.finditer(story) if purpose and m.group()!=purpose.group()),None)
        spending=next((m for m in expense.finditer(uses)
                       if BUDGET.search(uses[max(0,m.start()-105):m.end()+115])),None)
        if purpose and operation and spending:
            found.append(dict(rule="original_ulule_budget_exact_use_"+label,creator_activity=purpose.group(),
                              original_expense=spending.group(), original_operation=operation.group(),
                              expense_offset_normalized=spending.start()))
    if len(found)==1:
        return found[0],None
    return None,"specific_expense_and_independent_activity_not_established"


def main(repo, prev, source, output):
    _, reviewed = replay(repo,prev)
    candidates=defaultdict(list)
    by_native={}
    failures=Counter()
    for line_no,line in enumerate(source.open(),1):
        row=json.loads(line)
        if row.get("status")!="retrieved" or not row.get("archive") or not row.get("source_url") or not row.get("body_hash"):
            failures["missing_original_hash_or_prior_census_locator"]+=1
            continue
        key,url=record_identity(row,source)
        if key in reviewed:
            failures["already_credited"]+=1
            continue
        if key[0]!="Ulule" or urlsplit(url).hostname not in ("www.ulule.com","fr.ulule.com","ulule.com"):
            failures["unexpected_source_route"]+=1
            continue
        witnesses=by_native.setdefault(key,[])
        result,reason=examine(row)
        witnesses.append((route(key,url),row.get("launch_utc"),result,reason,line_no,row))
    for key, captures in by_native.items():
        if len({(address,date) for address,date,*_ in captures})!=1:
            failures["conflicting_native_dates_or_routes"]+=1
            continue
        proof = [item for item in captures if item[2]]
        if not proof:
            failures[captures[0][3]]+=1
            continue
        if len({item[2]["rule"] for item in proof}) != 1 or any(item[3]=="interactive_or_mixed_scope" for item in captures):
            failures["conflicting_offers_or_scope"]+=1
            continue
        _,_,result,_,line_no,row=proof[0]
        fields=("platform","native_id","title","launch_utc","canonical_url","source_url","body_hash","source_fields","archive","offset")
        candidates[result["rule"]].append({**{key:row.get(key) for key in fields},**result,
                    "source_frame_row":line_no, "verdict":"excluded",
                    "reason":"The original campaign budget specifies a concrete non-tabletop activity and associated expense."})
    with (output/"original-ulule-expense-decisions.ndjson").open("w") as stream:
        for records in candidates.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng=random.Random(48629)
    with source.open("rb") as stream:
        digest=file_digest(stream,"sha256").hexdigest()
    audit=dict(source_sha256=digest,scoped_unreviewed_native_ids=len(by_native),holds=dict(failures),
               candidates={k:len(v) for k,v in candidates.items()},
               samples={k:rng.sample(v,min(25,len(v))) for k,v in candidates.items()})
    (output/"original-ulule-expense-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k != "samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:5]))
