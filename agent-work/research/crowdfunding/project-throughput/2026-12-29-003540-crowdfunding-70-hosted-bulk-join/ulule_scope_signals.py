"""Select high-information authored offers from the archived Ulule residual."""
import re
import unicodedata


def clean(value):
    value = unicodedata.normalize('NFKD', value.casefold())
    return ''.join(c for c in value if not unicodedata.combining(c))


RPG = r'\b(?:jeu[x]?|game[s]?|ttrpg|rpg|hexcrawl|hexagone|roleplay|ludique|ludotheque|dungeon|donjon|campaign|campagne|cartograph\w+|carte[s]?|map[s]?|scenario[s]?|legende[s]?|escape|figurine[s]?|miniature[s]?|fantasy|imaginaire|gamer[s]?|aventures?|playable|boardgame|jeu video|video game|juego|rollenspiel|brettspiel|jdr|jouer)\b'
SIGNALS = {
    'musical_recording_or_performance': r'\b(?:album|single|ep|clip|concert[s]?|opera|fanfare|chorale|chanson[s]?|electroacoustique|soundpainting|cumbia|concerts?|recital|musique[s]?|tourn[eé]e musicale|symphonie)\b',
    'film_or_cinema': r'\b(?:film[s]? documentaire[s]?|documentaire[s]?|court[ -]?metrages?|long[ -]?metrages?|projection[s]?|cinema[s]?|film[s]?|web[ -]?serie|docufiction|fiction audiovisuelle|clip video)\b',
    'live_theatre_dance_or_exhibition': r'\b(?:piece de theatre|spectacle[s]?|exposition[s]?|danse[s]?|theatre[s]?|theatral|theatrale|scene choregraphique|choregraphie|cirque|carnaval|vernissage|comedie musicale)\b',
    'agriculture_food_or_restaurant': r'\b(?:restaurant[s]?|boulangerie[s]?|patisserie[s]?|chocolaterie[s]?|food[ -]?truck|ferme[s]?|poulailler[s]?|microbrasserie|brasserie artisanale|savonnerie|potager[s]?|permaculture|maraichage|agriculture|cuisine|agricole|ruches)\b',
    'specified_material_good': r'\b(?:pret[ -]?a[ -]?porter|vetements? (?:pour|adapt[ée]|enfants)|linge de maison|t[ -]?shirts?|sacs a main|bijouterie[s]?|bijoux artisanaux|chaussures?|veste[s]? (?:pour|en)|lingerie|ceramique[s]?|cosmetiques?|parfum[s]?|moto[cs]?|automobile[s]?|bicyclette[s]?|velo[s]?)\b',
    'community_service_or_physical_facility': r'\b(?:micro[ -]?creche|epicerie|defibrillateur[s]?|handisport|refuge[s]? pour animaux|arbres fruitiers|chantiers? participatifs?|rehabilitation|medecine|ecole[s]?|hopital|camping|clinique[s]?|centre equestre|atelier[s]? de couture|puits|ecoconstruction)\b',
    'sports_equipment_or_competition': r'\b(?:participation au marathon|triathlon[s]?|transat|traversee (?:de l.atlantique|en kayak)|tournoi (?:de football|de rugby|de judo)|championnat[s]? (?:de natation|du monde de|de france de)|club (?:de rugby|de football|de boxe)|ascension du mont blanc)\b',
    'specified_publication': r'\b(?:livre[s]? (?:de cuisine|de recettes|photo[s]?|photographique[s]?|de poesie)|recueil[s]? (?:de poemes|de poesie)|guide[s]? (?:touristique[s]?|gastronomique[s]?)|revue[s]? (?:litteraire[s]?|photographique[s]?)|atlas botanique|theses? (?:de|sur))\b',
}


def bucket(title, pitch):
    value = clean(title+' '+pitch)
    if re.search(RPG, value):
        return []
    return [k for k, s in SIGNALS.items() if re.search(s, value)]
