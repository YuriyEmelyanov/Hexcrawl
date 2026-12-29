"""Recognize declared non-RPG outputs with original corroborating text."""

import re


def rx(expression):
    return re.compile(r"\b(?:" + expression + r")\b")


# The two matches must refer to the same medium or funded physical activity.
RULES = {
    "fixed_book_edition": (
        r"roman(?:s)?|romantasy|roman graphique|bande dessinee|manga(?:s)?|conte(?:s)? pour enfants|(?:livre|album) (?:illustre|jeunesse|de recettes|photographique|pour enfants)|recueil (?:poetique|de poemes|de nouvelles)|biographie (?:de|d.)|(?:tome|volume) [0-9]+",
        r"premieres? pages? du roman|correction de (?:ma |mon |notre |ce |la |le )?(?:roman|livre|biographie)|(?:imprimer|impression de) (?:mon |notre |ce |le |la |du |nos |les )?(?:livres?|romans?|tomes?|biographies?|mangas?|exemplaires?|ouvrages?)|(?:livres?|romans?|tomes?|mangas?|recueils?|broches?) (?:en (?:version |format )?(?:papier|epub)|numerique|dedicace|numeriques|dedicaces|cartonne|hardback)|edition (?:brochee|reliee|de poche)|exemplaire (?:signe|dedicace|en (?:version |format )?papier)|pour publier (?:ce|mon|notre) (?:livre|roman|tome|recueil)",
    ),
    "fixed_motion_picture": (
        r"film (?:documentaire|de fiction|d.animation|de fin d.etudes)|court[ -]?metrage|long[ -]?metrage|documentaire (?:sur|de)|clip (?:musical|du groupe|de notre|de mon)|(?:video|clip) (?:officielle?|d.animation)",
        r"(?:location|achat) (?:de |du |d.un |d.une |des )?(?:cameras?|objectifs|materiel de tournage)|(?:repas|transports|remuneration|defraiement) (?:des |pour les |de notre |de l.)?(?:cadreurs?|figurants?|acteurs?|comediens?|equipe de tournage)|projections? (?:en avant[ -]premiere|du film|du documentaire)|(?:montage|mixage|etalonnage|distribution|generique) (?:du |de ce |de mon |de notre )?(?:film|documentaire|court[ -]?metrage|clip)|(?:tournage|post[ -]?production) (?:du |de ce |de mon |de notre )?(?:film|documentaire|court[ -]?metrage|clip)|sous.titrage (?:du film|du documentaire)|lien (?:prive|numerique|de visionnage) (?:du film|du documentaire)|(?:jour|jours|journees?) de tournage",
    ),
    "fixed_music_recording": (
        r"premier album|premier ep|premiere mixtape|nouvel album|nouvel ep|nouveau single|(?:album|disque|ep) (?:de chansons|musical|live|de jazz|de rock|de metal|de rap)|enregistrement (?:d.un album|de l.album|de notre album|de mon album|du nouvel album|de mon ep|de notre ep)|sortie (?:de mon album|de notre album|d.un vinyle)|projet discographique",
        r"pressage (?:d.un |du |de nos |de mes |de l.)?(?:vinyles?|cd|disques?|albums?)|(?:mixage|mastering|enregistrement|production) (?:de mon |de notre |de l.|des |du |d.un |de )?(?:ep|cd|vinyle|album|morceaux|pistes|disque|chansons)|studio (?:professionnel|d.enregistrement)|(?:mixage|mastering) et (?:mixage|mastering|pressage)|(?:vinyle|disque|album|cd) (?:dedicace|physique|numerique|signe)|album en (?:cd|vinyle)",
    ),
    "physical_busy_venue": (
        r"ouverture (?:d.une |d.un |de la |du |de mon |de ma |de notre )?(?:boutique|cafe|boulangerie|patisserie|restaurant|epicerie|atelier de ceramique|salon de coiffure|salon de the)|food[ -]?truck|patisserie ambulante|nouvelle boutique|nouveau restaurant|cafe (?:associatif|culturel)|epicerie (?:vrac|solidaire)|hotel.bar",
        r"(?:caution|loyer|droit au bail|amenagement|renovation|travaux) (?:pour |du |de la |de notre |d.un |de mon |de ma |d.une |des )?(?:local|boutique|restaurant|cafe|cuisine|salle|bar|epicerie)|fours? (?:professionnel\w*|a pain|a pizza)|chambre froide|materiel (?:de cuisine|de cuisson|de boulangerie|de patisserie)|machine a cafe|moulin a cafe|equipement de cuisine|(?:repas|brunch|dej[eou]uner|diner|menu) (?:pour (?:deux|2)|gastronomique|chez nous)|bon (?:d.achat|pour un repas|pour un diner)|degustation (?:des |de nos )?(?:patisseries|plats|produits)",
    ),
    "physical_health_or_animal_care": (
        r"soins (?:veterinaires|medicaux|dentaires)|operation (?:chirurgicale|du genou)|sauver (?:mon |ma |notre )?(?:chien|chat|jument|cheval)|fauteuil roulant|prothese (?:de jambe|mammaire|dentaire)|refuge (?:animalier|pour animaux|pour chiens|pour chats)",
        r"(?:frais|honoraires|factures?) (?:veterinaires|medicaux|d.hospitalisation|chirurgicaux)|(?:consultation|clinique) veterinaire|(?:achat|cout|prix) (?:du |d.un |de notre |de mon |de la |d.une )?(?:fauteuil roulant|materiel medical|prothese|medicaments)|sacs de croquettes|operation chez le veterinaire|financer son operation",
    ),
    "physical_stage_or_exhibition": (
        r"festival (?:d.avignon|de danse|de theatre|de musique|de cinema|culturel)|theatre (?:d.avignon|au festival)|spectacle (?:de danse|de theatre|de cirque|musical|vivant)|exposition (?:photo|photographique|itinerante|artistique)|concert (?:de jazz|de musique|caritatif|benefique)|participation au festival d.avignon",
        r"(?:location|achat|louer) (?:de |du |d.un |de la |d.une )?(?:salle|theatre|scen\w*|chapiteau|projecteur|materiel scenique|materiel de projection)|billets? (?:d.entree|pour le concert|de spectacle|pour le spectacle)|places? (?:pour l.exposition|de concert|pour la representation|pour le spectacle)|tirages? (?:des photos|photographiques)|accrochage (?:des oeuvres|de l.exposition)|remunerer (?:les|des) (?:musiciens|artistes|comedien\w*)|residence (?:artistique|de creation|de repetition)",
    ),
    "physical_sport_or_trip": (
        r"4l trophy|europ.raid|raid humanitaire|trail (?:solidaire|du mont.blanc)|marathon (?:de |du |des )|championnats? (?:du monde|d.europe)|course (?:au large|transatlantique)|(?:tour|traversee) (?:du monde a velo|a la voile)|international blues challenge",
        r"(?:frais|cout|prix) (?:d.inscription|d.hebergement|de transport|de deplacement|de repas|de voyage)|(?:inscription|transport|hebergement) (?:de l.equipe|des sportifs|au raid|au marathon)|(?:acheter|achat) (?:un |une |de |d.un |d.une )?(?:4l|billets? d.avion|equipement sportif)|preparation (?:de la |du |d.un )?(?:vehicule|4l|equipage)|billets? d.avion",
    ),
    "physical_farm_or_garden": (
        r"installation (?:paysanne|maraichere|agricole)|projet maraicher|ferme (?:maraichere|biologique|agroecologique|educative)|production maraichere|plantation (?:d.arbres|de fruitiers)|rucher (?:educatif|pedagogique|biologique)|potager (?:partage|educatif|solidaire)|creation (?:du |d.un |d.une |de notre )?(?:potager|verger|rucher)",
        r"(?:achat|installation|construction|financement) (?:d.une |des |d.un |de |du )?(?:serres?|tracteur|ruche[s]?|plants d.arbres|arbres fruitiers|cloture|systeme d.irrigation|poulailler)|graines? (?:de legumes|a semer)|acheter (?:des |les |une )?(?:ruches|plants|serre|arbres fruitiers)|plantation (?:de pommiers|d.arbres fruitiers)",
    ),
}
COMPILED = {rule: (rx(decl), rx(proof)) for rule, (decl, proof) in RULES.items()}
DISTRIBUTION = rx(r"livre.jeu|livre dont vous etes|en livre dont|univers jouable|jeu de role|rpg|aventures jouables|regles de jeu|fiche de personnage|lancement simultane")
FUNDING = rx(r"financ\w*|budget|contribution|collecte|cout\w*|objectif|budgetise\w*|euros|prix|devis|participat\w*|precommand\w*")


def evidence(headline, paragraphs, funding, rewards, normalize):
    head = normalize(headline)
    narrative = [normalize(row) for row in paragraphs[:18]]
    expenses = [normalize(row) for row in funding[:25]]
    reward_lines = [normalize(row) for row in rewards[:28]]
    if DISTRIBUTION.search(" ".join([head, *narrative, *expenses, *reward_lines])):
        return None

    hits = []
    for family, (declaration, proof) in COMPILED.items():
        anchor = declaration.search(head)
        if not anchor:
            continue
        allowance = next(((i, match.group()) for i, row in enumerate(expenses) if (match := proof.search(row))), None)
        if allowance:
            cost_index, expense = allowance
            hits.append((family, 0, cost_index, anchor.group(), expense, None))
            continue
        statement = next(((i, match.group()) for i, row in enumerate(narrative, 1)
                          if declaration.search(row) and FUNDING.search(row) and (match := proof.search(row))), None)
        if statement:
            paragraph, quote = statement
            hits.append((family, paragraph, -1, anchor.group(), quote, None))
            continue
        reward = next(((i, match.group()) for i, row in enumerate(reward_lines, 1) if (match := proof.search(row))), None)
        if reward:
            position, quote = reward
            hits.append((family, 0, -1, anchor.group(), quote, position))
    return hits[0] if len(hits) == 1 else None
