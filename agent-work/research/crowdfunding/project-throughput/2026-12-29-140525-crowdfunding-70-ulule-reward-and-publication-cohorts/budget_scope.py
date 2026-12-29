"""Recognize narrow campaign outputs using proposed expenses and delivery terms."""
from financed_objects import word
from exact_formats import PRIMARY_RPG, DIVERGENT
from author_scope import MIXED_OUTPUT, ACTION
from declared_purpose import declared_purpose

AMOUNT = word(r"[0-9][0-9 .,]{0,9}\s?(?:euros?|eur|chf|dollars?|cad)|[0-9]{2,5}\s?%")
DELIVERY = word(
    r"vous recev\w*|vous repartirez|vous pourrez (?:recevoir|obtenir|profiter)|contrepartie\w*|"
    r"une copie|livr\w*|marchandise|emballage|expedit\w*|frais d.envoi|precommand\w*|"
    r"abonnement|impress\w*|tirage|exemplaires?|coffret|un billet|un menu|dedicac\w*|"
    r"un invite|vous offre|expedie\w*|receipt|deliver\w*|a signed copy|ship\w*"
)
PRIOR_EDITION = word(
    r"seconde collecte|relancer la collecte|collecte precedente|bonus de la campagne precedente|"
    r"ancien(?:s|ne|nes)? campagne[s]?|double campagne|prolonge\w* la campagne|"
    r"ceux ayant deja (?:commande|souscrit)|deja proposes? lors du precedent|"
    r"previous campaign|repeat campaign"
)
MIXED_BROAD = word(
    r"jeux? et (?:bd|figurines|objets)|jeu grandeur nature|escape game|"
    r"gioco (?:da tavolo|di carte|di ruolo)|juego (?:de cartas|de rol|de mesa)|regolamento del gioco|"
    r"jeu(?:x)? video|videogames?|video game|guide de jeu|jdr|donjon[s]?|"
    r"cartes? de donjon|figurines? a jouer|jeu de strategie|jeu cooperatif"
)
RULES = {
    "print_binding_or_named_edition": (
        r"impression (?:de|des|du|d.)|livre(?:s)? (?:imprime\w*|broche[s]?|relie[s]?|"
        r"au format papier|au format a[45])|edition (?:reliee|brochee|papier)|alb(?:um|ums) cartonne[s]?|"
        r"(?:imprimer|publier) (?:le|notre|mon|un) (?:livre|roman|album|recueil|ouvrage)|"
        r"un tirage (?:imprime|de [0-9]+ exemplaires?)|impression et reliure|softcover|signed paperback|"
        r"(?:tirage|impression) des exemplaires|impression du tome",
        r"imprim\w*|isbn|broche[s]?|reli\w*|tome [0-9ivx]+|pagination|couverture souple|"
        r"exemplaires?|cartonne[s]?|editi\w*|livre[s]?|manuscrits?|pages|pagine\w*|epub|"
        r"print edition|book[s]?|romans?|bande dessinee"),
    "specific_music_cost": (
        r"couts? (?:de |d.)enregistrement|enregistrement (?:d.un |du |en )?(?:album|ep|studio)|"
        r"mastering|mixage (?:des pistes|de l.album)|pressage (?:des |du |de )?(?:cd|vinyle|disques?)|"
        r"production (?:du |de l.)clip|sortie de (?:notre|mon|l.) (?:album|ep)|"
        r"presse (?:des |du )?vinyle|studio d.enregistrement|professional mastering|recording studio",
        r"studio|mastering|pressage|mixage|cd|vinyle|enregistrement|"
        r"chanson[s]?|morceaux|musique[s]?|musiciens?|album studio|digital single|batterie|guitares?"),
    "specific_film_or_audio_production_cost": (
        r"materiel de tournage|location (?:d.une |de la )?camera|frais de tournage|journees? de tournage|"
        r"financer le tournage|post.production du film|realisation de notre (?:film|documentaire)|"
        r"monteur[s]?|sous.titrage|defraiement des comediens|realisation d.une fiction sonore|"
        r"musique du film|casting (?:du film|des comediens)",
        r"film|documentaire|court.metrage|sequences?|decors? du film|montage|"
        r"comedien\w*|generique|tournage|camera|creation sonore|episodes?|projection|screening"),
    "formal_meeting_show_or_public_performance_cost": (
        r"location (?:d.un theatre|d.une salle de (?:spectacle|concert)|du theatre|de la salle)|"
        r"cachets? (?:des|pour les) (?:artistes|comedien\w*|danseur\w*)|"
        r"fabrication des costumes|logement des artistes|frais de diffusion du spectacle|"
        r"droits d.auteur (?:sacem|pour la piece)|"
        r"participer au festival d.avignon|reservation pour le concert",
        r"theatre|salle de spectacle|spectacle[s]?|concert[s]?|cachets?|danseurs?|comediens?|"
        r"billet[s]?|representation|billetterie|scenograph\w*|scenes?|tournee|festival"),
    "dedicated_physical_commercial_space_cost": (
        r"materiel professionnel de cuisine|equipement de cuisine|achat d.un four|"
        r"installation d.un four|location du local commercial|achat d.un frigo|"
        r"renovation de la boutique|travaux d.amenagement du local|equipement du food.truck|"
        r"renovation de la cuisine|ouvrir mon restaurant|mise aux normes de la cuisine|"
        r"acheter des machines a coudre|cost of fitting out",
        r"boutique|licence|patisserie|boulangerie|cuisine|restaurant|caf[eé]|food.truck|"
        r"fours?|labo(?:ratoire)?|torr[eé]fact\w*|cuisson|boissons|epicerie|plats?|menus?|ventil\w*"),
    "visitable_real_world_asset": (
        r"r[eé]fection de la toiture|reparer la toiture|renovation du batiment|restauration de la facade|"
        r"acheter (?:des ruches|des arbres fruitiers)|creuser un puits|achat de pompes d.irrigation|"
        r"creer une salle de sport|materiel de jardinage|plate.bande potagere|"
        r"travaux de mise aux normes|materiaux pour les travaux|materiel agricole",
        r"constru\w*|charpente|batiment|travaux|remise en etat|amenag\w*|entretien|chantier|"
        r"finition|isolation|production agricole|recolte|verger|arbres|semences|irrig\w*|"
        r"village|rucher|pompe a eau|toit|visite du chantier"),
    "medical_social_or_animal_material_aid": (
        r"acheter des croquettes|achats? de croquettes|frais de veterinaire|"
        r"frais veterinaires|financer la sterilisation|frais de soins|prise en charge des soins|"
        r"achats? de denrees alimentaires|acheter des medicaments|achet(?:er|e) des fournitures scolaires|"
        r"achat de fauteuils? roulants?|distribution de repas chauds|restaurer l.enclos",
        r"soin[s]?|veterinaire[s]?|chiens?|chats?|refuge[s]?|beneficiaires?|"
        r"enfants|inegalites|precarite|hopital|maladies?|handicap|fauteuil|denrees|repas|"
        r"cartables?|fournitures|distribution|soignants?|st[eé]rilis\w*|nourriture"),
    "separately_described_physical_item_delivery": (
        r"confection des (?:vetements|manteaux|sacs|vestes|robes)|fabrication (?:des|de nos) (?:sacs|produits|chocolats|savons|bougies|"
        r"tasses|bijoux|chaussures|meubles)|production de notre propre (?:cafe|chocolat)|"
        r"mise en bouteille|couture de prototypes|emballage alimentaire|essences de bois|composition en coton|"
        r"fabrication de nos (?:conserves|confitures|produits laitiers)",
        r"coton|biologique|bois|ceramique|lait|alimentaire|cosmetique|tissus?|modele|taille|"
        r"cuisson|ingredients|bouteille|variete|plantes|textile|meubles|cuirs?|recharges?|"
        r"gourmandises?|savon|parfum|chocolat|expedition"),
    "declared_business_software": (
        r"(?:creer|developper|lancer|financer) (?:mon |notre |une |l.)?(?:application|logiciel|plateforme)|"
        r"application mobile (?:pour|qui)|developpement(?: technique)? (?:de l.application|du logiciel)|"
        r"finaliser l.application|mise en ligne (?:du site|de la plateforme)|hebergement du site",
        r"appli\w*|logiciel|utilisateurs?|utilisation|se connecter|abonnement|notifications|"
        r"mise en ligne|prototyp\w*|plateforme|tableau de bord|commande en ligne|"
        r"algorithme|serveurs?|application android|version ios|store")
}
COMPILED = {name:(word(a),word(b)) for name,(a,b) in RULES.items()}

def evidence_pairs(loc, body):
    source_ids = [i for i,t in enumerate(body) if t and (loc[i][0] == "description_funding" or
        loc[i][0] in ("title", "subtitle") or loc[i][0] == "description" and ACTION.search(t))]
    offers = [i for i,t in enumerate(body) if t and (
        loc[i][0] == "description_funding" or loc[i][0].startswith("reward") or ACTION.search(t))]
    for output, (subject, witness) in COMPILED.items():
        firsts=[i for i in source_ids if subject.search(body[i])]
        seconds=[i for i in offers if witness.search(body[i])]
        for first in firsts:
            f0,r0,_,_=loc[first]
            for second in seconds:
                f1,r1,_,_=loc[second]
                if first==second or body[first]==body[second] or f0==f1 and r0==r1 and f0 not in {"description_funding"}:
                    continue
                if f0==f1=="description_funding" and not (AMOUNT.search(body[first]) or AMOUNT.search(body[second]) or
                    DELIVERY.search(body[first]) or DELIVERY.search(body[second])):
                    continue
                if f0=="description" and f1.startswith("reward") and not (ACTION.search(body[first]) and DELIVERY.search(body[second])):
                    continue
                if f1=="description" and not (subject.search(body[second]) or DELIVERY.search(body[second])):
                    continue
                yield output, first, second
                break
            else:
                continue
            break

def match_budget_scope(loc, body):
    text = " ".join(body)
    if any(pattern.search(text) for pattern in (PRIMARY_RPG, MIXED_OUTPUT, DIVERGENT, PRIOR_EDITION, MIXED_BROAD)):
        return None
    matches=list(evidence_pairs(loc,body))
    # Resolve broad cost clues only when a single output family is supported.
    return matches[0] if len(matches)==1 else (declared_purpose(loc,body) if not matches else None)
