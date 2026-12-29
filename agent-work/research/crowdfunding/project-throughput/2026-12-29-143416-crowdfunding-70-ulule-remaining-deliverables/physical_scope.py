"""Extract a funded physical venue, product or real-world service from author statements."""
from financed_objects import word
from stated_purpose_scope import ROLE_RISK, EXTRAS

OBJECTS = {
    "physical_retail_venue": (
        r"concept.store|boutique physique|ouvrir (?:sa|notre|mon|un|une) (?:magasin|cafe|salon|librairie|boutique)|"
        r"salon de (?:the|coiffure)|cafe.friperie|animalerie|une garderie pour chiens|parc canin en interieur|"
        r"lieu de vie pour les entrepreneu|bar a jeux",
        r"achats? de marchandises|travaux|ouverture|inauguration|frais de location|assurances?|"
        r"loyer|magasin|stock|mobilier|vitrine|comptoir|deco\w*|carte de visite|acces au local|"
        r"cours sur place|boisson offerte|dans notre boutique|seance|placards?|local commercial"),
    "produced_printed_reading_material": (
        r"fanzine|art.book|artbook|hors.serie|recueil (?:de|d.)|"
        r"revue papier|saga sf.fantasy|roman (?:illustr[eé]|politique|noir|audio|graphique)|"
        r"livre[s]? (?:illustre|en auto.edition|jeunesse|de recettes|de cuisine|de cuisine|documentaire)|"
        r"bande dessinee|magazine de (?:mode|science|musique|cinema)|"
        r"monographie|ouvrage steampunk|livres photographiques",
        r"livres? papier|catalogue imprime|reliure|dedicac\w*|edition de luxe|impression de [0-9]+|"
        r"impression du livre|impression et distribution|prix du livre|choix de couverture|"
        r"un exemplaire|tirage|ex.libris|version epub|version imprim\w*|couverture rigide|"
        r"chapitre[s]? inedit[s]?|pages en couleur|le tome|le numero|papier epais|extraits? du livre"),
    "manufactured_apparel_or_fabric": (
        r"creer une marque de (?:vetements|lingerie)|vetements? (?:en coton|artisanal|ethiques?|de qualite)|"
        r"mode (?:ethique|engagee|eco.responsable)|textiles? (?:recycles?|ecologiques?)|"
        r"un vestiaire qui s.adapte|couture (?:industrielle|artisanale)|lingerie (?:inclusive|sans)|"
        r"fabrication (?:des|de nos) sacs|creation de (?:vetements|bijoux)|chaussure bio",
        r"chaussettes?|coton|soie naturelle|un chouchou|tour de taille|palette de couleurs|"
        r"vetements|t.shirt|confection|tissus?|matiere naturelle|polyester|pressage|fabrication|"
        r"de la dentelle|prod\w*|brod\w*|toile|couture|precommande"),
    "authored_food_or_beverage_product": (
        r"gourmandises asiatiques|unidoses de whey|premiere limonade|"
        r"biere brassee|cafe torre[fé]ie|produire notre biere|produire .*?confitures?|"
        r"sauce piquante|confection .*?chocolats?|gamme de boissons|"
        r"boisson (?:chaude|vegetale|gazeuse|petillante)|"
        r"gamme de bi[eè]res?|paquets? de cafe|lancer notre brasserie|torr[eé]facteur|paniers? gourmands?",
        r"ingredients|allerg[eè]nes?|produit (?:naturel|francais|local)|"
        r"sachet[s]?|pot[s]?|bouteilles?|boissons|go[uû]t|livraison|livres?|chocolats|"
        r"snacks?|barre[s]? de|tablette[s]? de|degustation|douzaine|pack [0-9]+"),
    "real_world_sport_or_expedition": (
        r"handball|championnat[s]? sporti\w*|europe.raid|"
        r"treck.in des gazelles|raid[s]? humanitaire[s]?|raid automobile|"
        r"trek humanitaire|trail solidaire|rallye (?:raid|dans le desert)|course a pied|"
        r"traversee (?:en kayak|en velo)|expedition dans (?:le desert|les andes)|"
        r"course en mer|championnat[s]? de (?:foot|basket|hand|rugby)",
        r"licence sportive|jouer le tournoi|inscription|logement|frais|motorisation|"
        r"achat du vehicule|maillot|equipement|baskets|course|se deplacer|"
        r"accompagner l.equipe|carburant|transport|entrainement|veterinaire"),
    "onsite_public_youth_or_social_service": (
        r"garderie (?:pour|de)|enfants et seniors|rencontres intergenerationnelles|"
        r"un espace de jeux pour enfants|tout.petits et leurs parents|seniors? isoles?|"
        r"cours d.alphab[eé]tisation|accueil de (?:jour|jeunes enfants)|"
        r"aider des eleves|soutien scolaire|de la gym pour|atelier[s]? pour enfants|"
        r"accompagner des aidants|salle de jeux pour enfants",
        r"ateliers?|enfants?|seniors?|structure|locaux|centre[s]? de|"
        r"premieres places|reservation|cours|commune|adhesion|entretiens?|soutien|"
        r"journ[eé]es? portes ouvertes|sorties intergenerat\w*|location|maternelle"),
}
PATTERNS = {label:(word(subject),word(witness)) for label,(subject,witness) in OBJECTS.items()}
OTHER_OFFER = word(r"jeu[x]? (?:de plateau|de societe|de cartes|video|de figurines)|board games?|tabletop|gamebook")
PRIMARY = word(r"notre|mon projet|ce projet|la collecte|financ\w*|prix|produire|creation|fabrication|editer|"
               r"nous lan[çc]\w*|nous creons|nous souhait\w*|nous avons besoin|ouvr\w*|"
               r"achat|vente|soutien|recolter|cout|pour permettre|on vous propose|il s.agit|est un|est une")
OPTIONAL = word(r"un exemple|idee future|optionnelle|produit secondaire|au titre des goodies|"
                r"projet precedent|campagne precedente|ancien projet|l.annee prochaine nous pourrions")

def detect_physical(loc, body):
    context = " ".join(body)
    if ROLE_RISK.search(context) or EXTRAS.search(context):
        return None
    outputs = []
    for label, (subject, witness) in PATTERNS.items():
        if OTHER_OFFER.search(context) and label != "physical_retail_venue":
            continue
        firsts = [i for i,t in enumerate(body) if subject.search(t) and not OPTIONAL.search(t)
                  and (loc[i][0] in {"title","subtitle","description_funding"} or
                       loc[i][0]=="description" and (loc[i][2] <= 5 or PRIMARY.search(t)))]
        seconds = [i for i,t in enumerate(body) if witness.search(t) and
                   (loc[i][0] in {"description_funding","reward_title","reward_description"} or
                    loc[i][0]=="description" and PRIMARY.search(t))]
        for first in firsts:
            second = next((i for i in seconds if i != first and body[i] != body[first]), None)
            if second is not None:
                outputs.append((label, first, second))
                break
    return outputs[0] if len(outputs)==1 else None
