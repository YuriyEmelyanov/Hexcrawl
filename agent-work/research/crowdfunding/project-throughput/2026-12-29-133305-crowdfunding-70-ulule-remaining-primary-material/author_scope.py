"""Recognize declared project outputs confirmed in an independent original field."""
import re
from financed_objects import word
from exact_formats import PRIMARY_RPG, DIVERGENT

# Genre adjectives, project titles and category labels alone are insufficient.
# Require explicit production, delivery, participation or spending evidence.
ACTION = word(
    r"collecte|fonds|cagnotte|financ\w*|budget|objectif|contribu\w*|dons?|soutien|"
    r"contreparties?|frais|depens\w*|recev\w*|livrai\w*|livr\w*|command\w*|"
    r"couts?|achats?|expedi\w*|fabric\w*|confect\w*|prod\w*|financement|"
    r"sorti\w*|publication|enregistr\w*|tourn\w*|pressage|imprim\w*|edition|"
    r"ouvrir|ouverture|inaugur\w*|organis\w*|particip\w*|present\w*|"
    r"launch\w*|fund\w*|pledge\w*|support\w*|your copy|ship\w*|print\w*|receive|costs?|"
    r"financiar|donaci[oó]n|edicion|publicacion|spedizione|acquista|sostener\w*|"
    r"prochain\w*|sera|nous souhaitons|nous voulons|j.aimerais|vous aurez"
)
MIXED_OUTPUT = word(
    r"livres? jeux?|livre et jeu|roman et jeu|jeu et (?:un )?(?:roman|livre)|"
    r"boite de jeu|plateau de jeu|meneurs? de jeu|pions?|"
    r"mecanique[s]? de jeu|jeux? de societe|joueurs? incarnent|jeu de plateau|"
    r"jeu de cartes|board games?|deck.building|pack de jeux|jeux? inclus|adventure module"
)
# Every pair specifies different evidence: a funded object, then its use,
# physical form, delivery action, or a more specific producer statement.
OUTPUTS = {
    "fiction_edition": (
        r"romans?|romantasy|roman.graphique|novellas?|tome [0-9ivx]+|recueil (?:de nouvelles|de poesie)|nouvelles fantastiques|"
        r"novel(?:la)?|poetry collection",
        r"broch[eé]s?|relie\w*|isbn|epub|livre (?:de [0-9]+ pages|papier|imprime)|roman|dedicac\w*|manuscrit|"
        r"impression|exemplaires?|tirage|hardback|paperback|signed copy|chapitre\w*"),
    "sequential_art_edition": (
        r"bande[s]? dessinee[s]?|bandes? dessinees?|comics?|manga[s]?|webtoon[s]?|doujinshi|"
        r"tiras comicas|fumetti|graphic novel",
        r"planches?|album|bande dessinee|tome|manga|broche|reliure|dedicac\w*|tirage|"
        r"noms? des auteurs|dessinateur|illustrat\w*|encrage|pages|impression|exemplaires?|"
        r"softcover|hardcover"),
    "other_printed_publication": (
        r"livre[s]? (?:illustre\w*|jeunesse|de recettes|de cuisine|de photographie|d.art|de photos|d.histoire)|"
        r"periodique|journal independant|magazine|revue (?:independante|litteraire|culturelle)|guide (?:de voyage|touristique)|"
        r"cahier[s]? pedagogique[s]?|agenda de poche|calendrier [0-9]{4}|book of (?:recipes|photos)|photobook|"
        r"catalogue d.exposition",
        r"papier|imprime\w*|impression|imprimeur|edition|numero [0-9]+|isbn|expedit\w*|tirage|"
        r"exemplaires?|dedicac\w*|couverture|format a[45]|pages|photograph\w*|"
        r"abonnement|print run|printed|shipped"),
    "film_or_series": (
        r"film[s]?|documentaire[s]?|court[s -]+metrage[s]?|long[s -]+metrage[s]?|"
        r"web.series?|serie documentaire|serie (?:web|animee|de fiction)|short film|feature film|cortometraje|"
        r"documentary|fiction sonore",
        r"generique|tournage|montage|cadrage|realisateur|projection|dvd|episodes?|diffus\w*|"
        r"avant.premiere|cinema|doublage|film|com[eé]diens?|webserie|filmmaker|film shoot|screening|subtitl\w*"),
    "music_release": (
        r"album[s]?|vinyle[s]?|enregistrement musical|musique[s]? originale[s]?|clip[s]? (?:video|musicaux|musical)|"
        r"ep [0-9]+ titres|disque vinyle|premier single|nouveau single|music album",
        r"pressage|mixage|mastering|studio d.enregistrement|cd|vinyle|album|concert|mp3|chansons?|"
        r"titres? inedits?|morceaux|musiciens?|acoustique|pochette|recording studio|physical copy"),
    "comic_or_photo_exhibition": (
        r"exposition (?:de photographie|photographique|artistique|itin[eé]rante)|reportage (?:photographique|photo)|"
        r"vernissage|expo (?:photographique|de photos)",
        r"tirage photo|tirages? photographiques?|vernissage|galerie|cimaises?|framing|"
        r"location de la salle|encadrement|exposer|impression des photos|photograph\w*"),
    "theatre_dance_and_concert": (
        r"festival|piece[s]? de theatre|theatre|concert[s]?|spectacles?|compagnie de danse|ballet|"
        r"cirque contemporain|dance performance|puppet show",
        r"billet[s]?|billetterie|places? (?:pour|au|aux)|horaire|programme|artistes?|scene|"
        r"repr[eé]sentations?|tournee|programmation|sonorisation|eclairage|cachets?|spectateurs?|"
        r"lieu de la representation|ticket[s]?|audience|festival pass"),
    "sport_travel_or_outdoor_class": (
        r"mara\w*thon|raid (?:solidaire|sportif|humanitaire)|expedition sportive|course cycliste|"
        r"traversee (?:en bateau|a la voile)|equipage|competition sportive|rallye|tournoi de (?:rugby|football|basket)|"
        r"championnats?|voyage (?:scolaire|humanitaire)|tour de france a velo|course au large|classe de mer",
        r"inscription|deplacement|billets? (?:de train|d.avion)|hebergement|frais de transport|"
        r"essence|carburant|velo|voile|bateau|marathon|vehicule|bus|logement|peage|licence sportive|"
        r"arbitrage|entrainement"),
    "in_person_class_or_therapy": (
        r"atelier[s]? (?:de couture|de ceramique|artistique[s]?|d.ecriture|pedagogique[s]?|de sensibilisation)|"
        r"formation (?:en ligne|professionnelle|a distance|a la photographie)|cours de (?:yoga|danse|couture|musique)|"
        r"music classes|classroom supplies|programme d.accompagnement",
        r"sessions?|seance[s]?|inscriptions?|intervenants?|formateurs?|participants?|"
        r"materiel pedagogique|atelier[s]?|frais de formation|cours|abonnement|en presentiel"),
    "food_and_drink": (
        r"confitures?|chocolats?|patisseries?|gaufres?|tommes?|moutardes?|charcuterie|sauces? piquantes?|"
        r"biere[s]? artisanale[s]?|vin[s]? naturel[s]?|cafe[s]? de specialite|sirop[s]? de|jus de|the glace|"
        r"yaourts?|kefir|infusions?|tisanes?|huile d.olive|soupe[s]?|fromages?|miels?|bieres?|"
        r"thes? (?:biologiques?|a infuser|sans theine)|farine[s]?|biscuit[s]?|bouillon[s]?|"
        r"coffret[s]? gourmand[s]?|olive oil|coffee beans|hot sauce|craft beer|chocolate bar",
        r"[0-9]+ ?(?:g|kg|ml|cl)|caisse[s]?|bouteille[s]?|canettes?|pots? de|sachet[s]?|debouche|"
        r"cafe moulu|recettes?|lot de|des degustations|degustation|fabrication artisanale|"
        r"ingredients?|production locale|boite[s]? de|coffret[s]? de|cuisine|alimentaire|flacons?"),
    "personal_care_products": (
        r"savons?|shampoings?|creme[s]? (?:hydratante[s]?|pour le visage)|cosmetiques?|huile corporelle|"
        r"baume[s]? (?:levres|corps)|rouge a levres|gel douche|deodorants?|skin care|skincare|body oil|"
        r"soaps?|perfume|parfum[s]? (?:pour|naturel[s]?)",
        r"flacons?|savonnerie|formulation|emballages?|emballage|ingredients?|"
        r"cosmetique|saponifi\w*|coffret|biologique|laboratoire|soin du corps|huile\w*|"
        r"[0-9]+ ?(?:ml|g)|recharge|parfum|pour la peau"),
    "apparel_and_daily_accessory": (
        r"robes?|pantalons?|vestes?|pull[s]?|t.shirts?|chemise[s]?|chaussettes?|sweat[s]?|jeans?|"
        r"lingerie|combinaison (?:de sport|de travail)|foulards?|baskets?|chaussures?|"
        r"sac[s]? (?:a dos|a main|banane|de sport)|bonnets?|casquettes?|"
        r"collection de vetements|leather bag|wearable jacket|hoodie",
        r"confect\w*|couture|textile|tailles?|matiere[s]?|tissus?|impressions? sur|"
        r"vetements?|polyester|coton|denim|sangles?|cuirs?|inserts?|ateliers? de fabrication|"
        r"finitions?|couturi\w*|impression textile|lavage|hoodie|fabric"),
    "craft_and_decor": (
        r"lampe[s]? (?:artisanale[s]?|de chevet|de bureau|d.ambiance)|bougie[s]?|ceramiques?|"
        r"pendentif[s]?|bijoux|bijou|sculptures?|affiche[s]? imprimee[s]?|"
        r"boucle[s]? d.oreille|bracelet[s]?|bougies? parfumees?|lampshade|pottery|enamel pin",
        r"cire|argile|cuisson|emaill\w*|ceramiqu\w*|sertiss\w*|fabric\w*|moule\w*|"
        r"impression|tirage|argent massif|atelier|heures de combustion|materiaux|parfum|"
        r"mec[h]?es?|collection|expedi\w*"),
    "restaurant_shop_farm_and_venue": (
        r"restaurant[s]?|food.truck|patisserie|boulangerie|epicerie|brasserie|librairie|"
        r"salon de the|caf[eé] associatif|cafe culturel|cabinet de|boutique[s]? physique[s]?|"
        r"ferme[s]? (?:pedagogique[s]?|maraichere[s]?|urbaine[s]?)|cantine|coffee shop|"
        r"cantine[s]? solidaire[s]?|micro.creche",
        r"loyers?|local|cuisine|amenage\w*|four[s]?|restaurant|table[s]? de|tables?|bar[ s]|"
        r"menu\w*|brunch|camion|salle de|travaux|renovation|equipment|machines?|"
        r"ouvrir les portes|accueillir|materiel professionnel"),
    "animal_care_or_farm_equipment": (
        r"refuges? (?:animal|pour|de)|association (?:de protection animale|animaliere)|"
        r"animaux abandonnes|chiens? errants?|sterilisation de chats|chenils?|"
        r"apiculture|ruches?|enclos|moutons?|poulailler[s]?|protection des chats",
        r"veterin\w*|soins|croquettes|vaccins?|sterilis\w*|nourriture|nourrir|aliment\w*|"
        r"enclos|chenil|paturage|aide aux animaux|medicaments|animaux\b|ferme|chats?"),
    "real_world_public_site_and_construction": (
        r"restauration (?:d.une eglise|d.un monument|de la chapelle)|"
        r"jardin[s]? (?:partage[s]?|communitaires?|collectif[s]?|d.enfants)|"
        r"construire (?:un (?:puits|pont|batiment|centre) |une ecole)|"
        r"centre culturel|salle de sport|tiers.lieu|terrain de sport|accueil de jour",
        r"toiture|charpente|isolation|maconnerie|entrepreneurs?|amenage\w*|"
        r"renove\w*|restaure\w*|travaux|batiments?|chantiers?|equip\w*|mobilier|"
        r"plancher|cloture|installations?|acces"),
    "solidarity_or_direct_relief": (
        r"familles? (?:sinistrees?|demunies?)|aide aux (?:sans.abri|etudiants?|refugies?|sinistres?)|"
        r"maraude[s]?|distribution (?:de repas|de nourriture|de kits sanitaires)|"
        r"banque alimentaire|collecte (?:de denrees|pour l.association)|"
        r"clinique mobile|secours populaire|operation caritative",
        r"actions? solidaires?|regularis\w*|aider|distribu\w*|repas|produits de premiere necessite|"
        r"nourriture|kits?|association|hebergement|beneficiaires?|besoins? urgents?|"
        r"activites? solidaire[s]?|besoin[s]? de soutien|donateurs?")
}

COMPILED = {output:(word(subject),word(witness)) for output,(subject,witness) in OUTPUTS.items()}

def match_author_scope(loc, body):
    text = " ".join(body)
    if PRIMARY_RPG.search(text) or DIVERGENT.search(text) or MIXED_OUTPUT.search(text):
        return None
    supports = [i for i,t in enumerate(body) if t and (
        loc[i][0] == "description_funding" or loc[i][0].startswith("reward") or ACTION.search(t))]
    offers = [i for i,t in enumerate(body) if t and (loc[i][0] in {"title","subtitle","description_funding"} or
        loc[i][0] == "description" and (loc[i][2] <= 4 or ACTION.search(t)))]
    matches = []
    for output, (identifies, corroborates) in COMPILED.items():
        firsts = [i for i in offers if identifies.search(body[i])]
        seconds = [i for i in supports if corroborates.search(body[i])]
        for first in firsts:
            for second in seconds:
                if first == second or body[first] == body[second]:
                    continue
                # A reward or budget witness must corroborate the declared output.
                # A main description can substitute only with explicit producer action.
                if (loc[second][0].startswith("reward") or loc[second][0]=="description_funding" or
                    ACTION.search(body[second]) and identifies.search(body[second])):
                    # Identity is anchored in visible title/preview, or in a declaration of funding.
                    if first > 1 and not ACTION.search(body[first]):
                        if not (identifies.search(body[0] + " " + body[1]) or
                                identifies.search(body[second]) and ACTION.search(body[second])):
                            continue
                    matches.append((output,first,second))
                    break
            else:
                continue
            break
    return matches[0] if len(matches) == 1 else None
