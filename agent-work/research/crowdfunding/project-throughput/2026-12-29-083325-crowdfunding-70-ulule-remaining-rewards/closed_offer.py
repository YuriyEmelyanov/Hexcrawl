"""Pair a funded heading or description with an independently named reward."""
import re
from bound_deliverable import ALIAS, REGIONAL_OR_PLAYABLE

def words(pattern):
    return re.compile(r"\b(?:" + pattern + r")\b")

GAMES = {
    'dexterity_or_sports_equipment': (r"jeu[x]? (?:de palets|de quilles|de flechettes|de petanque|de boules|d.adresse|en bois d.adresse)|piste (?:de billard|de bowling)|table (?:de billard|de ping.pong)|jeu de lancer|lancer (?:de haches|d.anneaux)|jeu de cornhole", r"palets?|quilles?|flechettes?|anneaux|planche|plots?|balles?|filet|boules?|cible[s]?"),
    'closed_trick_taking_memory_or_family': (r"jeu[x]? (?:de belote|de tarot classique|de memorisation|des sept familles|des 7 familles|de memoire|de paires|de plis|de levees|de dominos|de bingo|de loto)|jeu (?:du mistigri|du memory)|jeu de quiz", r"loto|pack de jeux|memory|dice|tuiles?|commander|exemplaires?|(?:1|2|3|un|deux) jeux?|quiz|paquet|dominos?|cartes?"),
    'fixed_answer_party_game': (r"jeu[x]? (?:de devinettes|de questions et reponses|de mots croises|de culture generale|de blind test|d.apero)|quiz sur|quizz sur|retrouver les mots|de mots (?:pour|en famille)|jeu de deviner|mots a deviner", r"chronometre|reponses|quiz|quizz|devinettes?|mots|joueurs?|boites?|cartes?|pack|version papier|exemplaires?"),
    'competitive_score_game': (r"jeu (?:de societe|de plateau|de cartes) (?:competitif|familial|de strategie|de course)|jeu (?:de course|de rapidite|de placement d.ouvriers|de gestion de ressources)|(?:jeu de cartes|jeu de societe) et (?:de rapidite|d.adresse)", r"points de victoire|scores?|le premier joueur|total de points|jetons? de score|avoir le plus de points|gagner la partie en|cartes de score"),
    'digital_game_application': (r"jeu[x]? video|video game|jeu mobile|application ludique|serious game|jeux sur telephone", r"version (?:pc|mac|steam|switch|android|ios|windows|playstation)|cle (?:steam|epic)|code (?:steam|de telechargement)|application (?:android|ios)|en acces anticipe sur steam|jeu telechargeable|app store")
}
PRODUCTS = {
    'independent_fiction_print': (r"roman[s]? (?:sur |policier|historique|jeunesse|fantastique|fantasy|d.antici\w*|auto.edite|d.aventures|d.amour|de fiction|de fantasy)|roman (?:urban|dark) fantasy|anthologie de nouvelles|duologie de fantasy|trilogie de romance|livre[s]? (?:pour enfants|de poesie|de nouvelles)|light novel|manuscrit de fiction|premier roman|nouveau roman|mon roman|bande dessinee|album jeunesse|litterature jeunesse|roman graphique|album de bd|manga fantastique|manga independant|recueil de poesie|illustrations botaniques", r"livres?|edition|manuscrit|albums?|broch\w*|relie\w*|dedicac\w*|jaspage|couverture[s]?|chapitres?|tome[s]?|exemplaires?|ex.libris|epub|papier|e.book|pdf|coffret"),
    'education_reference_or_recipe_publication': (r"livre[s]? (?:de recettes|de cuisine|de photographies|de portraits|de tricot|de jardinage|pedagogique|de vulgarisation)|guide (?:de voyage|touristique|pratique|gastronomique)|ouvrage (?:biographique|historique|pedagogique|photo\w*)|carnet de voyage|imagier|livre de coloriage|livre d.activites pour enfants|livre cherche et trouve|revue (?:scientifique|historique|de litterature)|dictionnaire (?:illustre|etymologique)|lexique (?:historique|illustre)", r"livres?|albums?|broch\w*|relie\w*|dedicac\w*|couverture[s]?|recettes?|tome[s]?|exemplaires?|tirages?|papier|e.book|pdf|coffret|guide"),
    'consumer_goods': (r"jeu de vaisselle|produits? cosmetiques|savon[s]? (?:naturel[s]?|artisana\w*)|shampoing[s]? solide[s]?|peigne[s]? en bois|sacs? en cuir|sacs? de sport|sac a langer|sac[s]? de voyage|ceinture[s]? en cuir|bijoux (?:recycles?|artisan\w*|ethiques?)|chaussures? de (?:course|sport|randonnee)|chaussettes? (?:en laine|chaudes?|de sport)|bougies? (?:parfumees?|artisanales?|naturelles?)|linge de maison|marque de vetements|robe[s]? de (?:mariee|soiree)|casquette[s]? en|tenue[s]? de sport|lunettes? de soleil", r"bougie[s]?|boucles? d.oreille[s]?|bracelets?|bagues?|colliers?|ceintures?|sacs?|shampoing[s]?|savon[s]?|pantalons?|foulards?|robes?|chaussures?|tees?.shirts?|casquettes?|tasses?|bols?|lunettes?|bon[s]? d.achat|coffret|pack"),
    'food_and_drink_or_edible_garden': (r"chocolaterie artisanale|biere artisanale|brasserie artisanale|huile d.olive|safraniere|cafe[s]? de specialite|sirop[s]? artisanal|cidrerie|farine (?:locale|biologique)|fromages? (?:au lait|artisana\w*)|potager (?:collectif|urbain|partage)|poulailler (?:scolaire|collectif)|rucher[s]?|micro.ferme|verger (?:bio|agroecologique|participatif)|ferme perma\w*|maraichage biologique|produire des legumes|apiculture (?:urbaine|artisanale)|jardin pedagogique", r"miel|fromage|legumes?|graines?|fruits?|semences?|chocolats?|cafe|degust\w*|bouteilles?|biere[s]?|caisse[s]?|poules?|ferme|don d.un arbre|plante[s]?|pousse[s]?|paniers?|recolte|du potager"),
    'physical_venue': (r"bar a jeux|bar a vins?|restaurant[s]? [a-z]+|cafe culturel|coffee shop|salon de the|cafe associatif|cantine solidaire|restaurant vegetarien|librairie[s]? independante[s]?|librairie[s]? itinerante[s]?|epicerie de village|epicerie bio|micro.creche|studio de yoga|boulangerie artisanale|reparer des velos|boutique de producteurs|escape room|salle d.escape game|salle d.escalade|atelier (?:de poterie|de ceramique)|espace de coworking", r"billets?|pass|diner|reservation|repas|pizza[s]?|viennoiserie[s]?|menus?|degustation|plats?|table pour|brunch|invitation|location|abonnement|atelier[s]?|initiation|cours d.essai|seance|commande[s]? au|sur place"),
    'onsite_arts_and_sport': (r"festival (?:de musique|de cinema|de danse|de theatre|de jazz)|concert[s]? (?:de jazz|de rock|de metal|caritatif)|representations? theatrales?|spectacle[s]? (?:de danse|de theatre|en plein air)|marathon (?:de|du|des)|stage (?:de surf|de danse|d.equitation)|competition (?:sportive|de voile|de judo|de surf)|championnat[s]? (?:de judo|de surf|de France|d.europe)|triathlon (?:de|du|d.)|tournoi de badminton", r"billets?|entrees?|places?|pass|invitation|tickets?|maillot|course|dossard|programme du festival|reservation|atelier|affiche|cours|seance"),
    'recorded_work': (r"podcast (?:documentaire|de temoignages|musical|independant)|serie (?:documentaire|d.animation|de podcast)|court.metrage|long.metrage|film[s]? (?:documentaire[s]?|d.animation|de fiction)|clips? (?:musical|video)|album[s]? (?:de chansons|musical|live|de jazz)|nouvel (?:album|ep)|premier(?:e)? (?:album|ep|cd|vinyle)|sortie (?:de l.album|du single)", r"cd|ep|vinyle|album|concert|livret|edition physique|ecoute|musique|audio|wav|mp3|film|visionnement|avant.premiere|projection|generique|telechargement|episode")
}
FORMATS = {label: (words(heading), words(reward)) for label, (heading,reward) in (GAMES | PRODUCTS).items()}
MORE_HOLDS = words(r"pointcrawl|hexture|hex.travel|cairn|mausritter|shadowdark|pathfinder|brp|wanderhome|d6 system|systeme d20|zinequest|mork borg|mothership rpg|legends? of the mist|old.school essentials|regles pour meneur")
UNDISCLOSED_FORMAT = words(r"regles de voyage|cartes de [a-z]+ region|a l.echelle regionale|exploration de regions|atlas de [a-z]+ royaume|scenarios? de campagne|faites vos propres cartes")

def get_rewards(reward):
    return ' '.join(map(str,reward.values())) if isinstance(reward,dict) else str(reward or '')

def evidence(title_pitch, paragraphs, budget, rewards, normalize):
    # The first paragraph can name the product when the headline only names its brand.
    story = [normalize(title_pitch), *map(normalize, paragraphs)]
    costs = list(map(normalize, budget))
    offer_names = [normalize(get_rewards(reward)) for reward in rewards]
    text = ' '.join([*story, *costs, *offer_names])
    if any(pattern.search(text) for pattern in (ALIAS, MORE_HOLDS, UNDISCLOSED_FORMAT)):
        return None
    # Core guard contains "jeu de cartes" and "jeu de société", which are
    # permitted only when a specific non-RPG mechanic gives explicit scope.
    game_guard = words(r"hexcrawl\w*|hexmap\w*|hexag\w*|regional maps?|cartograph\w*|carte de regions?|roleplay\w*|rolist\w*|jeux? de roles?|jdr|ttrpg|rpg|gamebook|livres?[ -]jeux?|donjons?|dungeons?|figurines?|miniatures?|wargames?|dnd|d20|rollenspiel|jeux? narratifs?|role playing|wargame")
    matched = []
    for label, (what, how) in FORMATS.items():
        guard = game_guard if label in GAMES else REGIONAL_OR_PLAYABLE
        if guard.search(text):
            continue
        heading = next(((pos, hit) for pos, part in enumerate(story[:4]) if (hit := what.search(part))), None)
        if heading is None:
            continue
        reward = next(((pos, hit) for pos, part in enumerate(offer_names, 1) if (hit := how.search(part))), None)
        if reward is None:
            continue
        j, anchor = heading
        ri, supplement = reward
        if label == "competitive_score_game" and not any(how.search(part) for part in story[1:]):
            continue
        matched.append((label, j, -1, anchor.group(), supplement.group(), ri))
    return matched[0] if len(matched) == 1 else None
