"""Determine project scope from actual original reward descriptions."""
import re
from closed_offer import FORMATS, GAMES, MORE_HOLDS, UNDISCLOSED_FORMAT, words
from bound_deliverable import ALIAS, REGIONAL_OR_PLAYABLE

GAME_GUARD = words(
    r"hexcrawl\w*|hexmap\w*|hexag\w*|regional maps?|cartograph\w*|carte de regions?|"
    r"roleplay\w*|rolist\w*|jeux? de roles?|jdr|ttrpg|rpg|gamebook|livres?[ -]jeux?|"
    r"donjons?|dungeons?|figurines?|miniatures?|wargames?|dnd|d20|rollenspiel|jeux? narratifs?"
)
EXPLICIT = {
    'physical_skincare': (r"deodorants?|savon[s]? (?:naturel[s]?|artisana\w*)|shampoing[s]?|serum hydratant|gel douche|baume hydratant|huile de soin|baume a levres", r"peau|cheveux|soin[s]?|flacon[s]?|tube[s]?|parfum[s]?|[0-9]+\s*ml|deodorant|savon|hydrat\w*"),
    'physical_clothing': (r"sweats?|tee[ -]?shirts?|t[ -]shirt[s]?|jeans?|culotte[s]?|shorts?|maillot[s]?|foulard[s]?|chaussette[s]?|robe[s]?|soutien.gorge", r"taille[s]? (?:s|m|l|xl|xs|xxl|enfant)|coton|tissus?|polyester|lin|laine|merinos|vetements?|lingerie|mailles?|sur.mesure"),
    'published_board_game_mechanics': (r"jeu[x]? (?:de plis|de familles|de levees|de memo(?:ire)?|de mots|des 7 familles|des sept familles|d.apero|de quilles|de palets|de devinettes)|(?:quiz|quizz) (?:sur|de)", r"jeu[s]?|cartes?|regles?|joueurs?|boite|familles|exemplaire|pack"),
    'physical_comic': (r"bande[s]? dessinee[s]?|manga[s]?|roman graphique|album de bd|comic book|graphic novel", r"exemplaire[s]?|couverture[s]?|pages?|tome[s]?|dedicac\w*|ex.libris|edition|illustration|papier|encre"),
    'physical_book': (r"roman[s]? (?:jeunesse|fantasy|d.aventures|d.amour|de fantasy|historique|policier|graphique|fantastique|d.anim\w*)|tome[s]? [1-9] de (?:notre|mon) roman|livre[s]? (?:illustre[s]?|de recettes|de cuisine|de poesie|de jardinage|de photographies|de contes|pour enfants)|photobook|romantasy|roman de science.fiction", r"pages?|couverture[s]?|tomes?|dedicac\w*|edition|livre[s]?|broch\w*|relie\w*|exemplaire|epub|papier|pdf"),
    'fixed_film_release': (r"court.metrage|long.metrage|film[s]? (?:d.animation|documentaire[s]?|de fiction)|documentaire (?:audio|sur|film\w*)", r"film|ecran|visionnage|dvd|blu.ray|copie (?:numerique|digitale)|generique|avant.premiere|projection"),
    'drink_or_food': (r"pots? de miel|bouteilles? de biere|bouteilles? de vin|huiles? d.olive|sachets? de cafe|tablette[s]? de chocolat|coffret[s]? de the|gourmandises? chocolat\w*|sachets? de tisane", r"miel|bouteilles?|huile|chocolat|cafe|bieres?|jus|degust\w*|cidre|boisson|grains?|ruch\w*|[0-9]+\s*(?:g|cl|ml)"),
    'music_recording': (r"album[s]? (?:en (?:cd|vinyle)|musical|de chansons|de musique)|vinyle[s]? du (?:single|disque)|cd (?:du nouvel album|dedicasse|de musique|du concert)", r"vinyle|album|concert|livret|edition physique|ecoute|musique|audio|wav|mp3|chansons?"),
    'geared_physical_goods': (r"marmite[s]? solaire[s]?|capteur[s]? (?:d.eau|de douche)|balises? d.alerte|purificateur d.air|pochette[s]? en tissu|pochon[s]? personnalisable[s]?|malle[s]? pour enfants|sacoche[s]? (?:de ville|de velo|en cuir)|douche[s]? sans eau|gourde[s]? filtrante[s]?|casque[s]? bluetooth|chargeur[s]? solaire[s]?|flacon[s]? reutilisable[s]?|couverts? en bambou", r"table|l.?unite|livraison|charges?|usb[ -]?c|version|cm|appareil|materiau|gant[s]?|dimensions?|etui|emballage|pression|debit|batterie|portable|installation"),
    'physical_puzzle_or_toy': (r"puzzles? de [0-9]+ (?:pieces|morceaux)|puzzle[s]? (?:adulte[s]?|en bois|illustre[s]?|concu[s]?|made in)|jeux? et jouets? en bois|jeux? de construction (?:en bois|complet)|blocs de bois qui s.assemble|jouet[s]? (?:en bois|en tissu)|doudou[s]? (?:en tissu|en coton|personnalise[s]?)", r"pieces?|boites?|[0-9]+\s*cm|fabriqu\w*|livraison|age[s]? recommande[s]?|plans?|jouet[s]?|exemplaires?|illustrations?"),
    'nonfiction_culture_package': (r"box (?:culturelle|litteraire|bien.etre|de livres)|abonnement a (?:la revue|notre revue|le magazine)|coffrets? (?:lecture|de naissance)|cartes etapes (?:bebe|naissance)|guide confidentiel (?:du|des|de)|cahiers? de vacances|cahiers? (?:pedagogique|d.exercices)", r"chapi\w*|guide|photos?|livres?|litteraire|revue|broch\w*|lecture|abonnement|imprim\w*|livraison|pages?|exemplaires?|edition|collection[s]?"),
    'specified_fiction_edition': (r"one.shot de (?:fantasy|science.fiction)|roman au format|fiction (?:d.aventure|romantique)|dark fantasy m/m|romance paranormal\w*|premier roman|roman (?:au |en )?(?:format |version )?(?:numerique|broche|relie|e.book|dedicace)|saga (?:de |de la )?(?:fantasy|romance)|lecture jeunesse|livre[s]? (?:relies?|broches?) dedicasse[s]?", r"livres?|broch\w*|relie\w*|dedicac\w*|exemplaires?|isbn|mise en page|epub|coffret|edition|actes?|volumes?|tomes?|pages?"),
    'commercial_food_offer': (r"barres? proteinee[s]?|snacks? energetique[s]?|snack[s]? bio|recette[s]? hopopote|sodas? naturels?|boisson[s]? petillante[s]?|complements? d.hydratation|extrait[s]? de cafe|marmelad[ae]s?|marmellate|beurre de noisette|barre[s]? de cereales", r"boisson|recettes?|ingredi\w*|[0-9]+\s*(?:g|cl|ml)\b|boite[s]?|sachet[s]?|canettes?|pack[s]?|verre[s]?|etui[s]?|degust\w*|livraison"),
    'clothing_accessory_fashion': (r"vestiaire (?:d.interieur|de bebe|biologique)|chemise en coton|robes? (?:chenna[iï]|en lin|evasee)|blouse[s]? (?:gabi|en lin|en soie)|medaille de bienveillance|sacoche[s]? (?:parfaite|unisexe)|top[s]? (?:olive|en coton|en soie)|debardeurs? (?:de sport|running)", r"brod\w*|coton|voile|capuch\w*|matiere|doublure[s]?|couleur[s]?|ecru|passement\w*|taille[s]?|livraison|van het|stof"),
    'explicit_commercial_garments': (r"linge de maison|marque de mode|ligne de (?:vetements|lingerie)|vestiaire|collec\w* de vetements|d[eé]bardeurs?|jerseys?|t.shirts?|tees?.shirts?|talons? de chaussures|brassieres?|chaussettes?|jeans?|pantalons?|manteaux?|vestes?|foulards?|chemises?|robes?|culottes?|lingettes?|langes?", r"contrepartie|couture[s]?|tour de taille|tailles?|couleur[s]?|sur.mesure|unisexe|coton|tissus?|polyester|rayonne|lin|laine|mailles?|brod\w*|[0-9]+\s*cm|livraison|made in france"),
    'named_physical_household_goods': (r"bougies?|coussins?|rubans?|brosses a dents|matelas|paniers?|lingettes?|couvertures de lit|couverts?|porte.monnaies?|chouchous?|bagues?|colliers?|bracelets?|sacoches?|pochons?|vases?|pochettes?|cont[eé]nants? reutilisables?", r"linge|parfums?|cire[s]?|poterie|ceramique|cuir|crochet|metal|bois|tissus?|acier|pierre|cotons?|lavab\w*|dimensions?|[0-9]+\s*(?:cm|mm)|livraison|paquet[s]?|coffret"),
    'specific_assembled_jigsaw': (r"mini.puzzle|puzzle[s]?|jeux? de construction physique|casse.tetes? en bois", r"assembl\w*|[0-9]+ pieces|pieces de puzzles?|panneaux?|illustration|formats? (?:a4|a5|rectangulaire)|panorami\w*|boites?|carton|interieur de ton puzzle"),
    'literal_single_author_fiction': (r"roman[s]? (?:broche[s]?|relie[s]?|numerique[s]?|papier|illustr[eé][s]?|in[eé]dit[s]?)|roman[s]? de [a-z]+|deux romans|trois romans|roman au format|exemplaire de mon roman|recueil (?:de contes|de poemes|de nouvelles)|romans? (?:deja |entierement )?dedicaces?", r"broch\w*|relie\w*|dedicac\w*|epub|livres?|edition|papier|couverture[s]?|isbn|pages?|exemplaires?|tirages?|marque.page"),
    'documented_inperson_service': (r"cours de danse|cours de poterie|atelier de couture|atelier de ceramics?|cours de piano|stage de danse|ateliers? de massage|visite guidee|excursion guidee|stage de yoga|diner[s]? gastronomique[s]?|abonnement (?:a la salle|au club)|abonnement fondateur", r"participants?|seanc\w*|places?|billets?|invitation[s]?|rendez.vous|rencontre|duree|pour [0-9]+ personnes|horaires?|sur place|heures?|journee|week.end"),
    'professional_food_produce': (r"paniers? de legumes|cagettes?|coffrets? d.epices|assortiment d.epices|marmelades?|bieres?|sodas?|sirop[s]?|napolitains?|infusion[s]? de plantes|tartelettes?|sachets? de cafe|fromages?|sausages?|bouteilles? de [a-z]+|barres? proteinees?", r"gourmand\w*|region\w*|grammes?|[0-9]+\s*(?:ml|cl|g)\b|livraison|cuisine|manger|gout|saveurs?|degustation|caisse|canettes?|bouteille|bieres?|cafe|chocolat")
}
EXPLICIT = {label:(words(what),words(how)) for label,(what,how) in EXPLICIT.items()}

PACK_PART = words(r"compos\w* de|contient|pack (?:inclut|comprend|contient)|inclu\w*|tu recevras|vous recevrez|tu trouveras|un exemplaire|un lot de|lot de [0-9]|votre exemplaire|un coffret|ton exemplaire|your copy|you get|you will receive|vos contreparties")
EXTRA = words(r"ancienne edition|ancien tome|edition precedente|deja parue|prerequis|extension de [a-z]+ jeu|edition numero [0-9]+ disponible depuis|ancien\w* campagne|plus un scenario|et une carte de la region|plus un kit de jeu")

FAMILY = {
    'independent_fiction_print': 'fiction_publication',
    'specified_fiction_edition': 'fiction_publication',
    'physical_comic': 'fiction_publication',
    'physical_book': 'fiction_publication',
    'education_reference_or_recipe_publication': 'reference_publication',
    'nonfiction_culture_package': 'reference_publication',
    'consumer_goods': 'physical_product',
    'geared_physical_goods': 'physical_product',
    'clothing_accessory_fashion': 'physical_product',
    'physical_clothing': 'physical_product',
    'physical_skincare': 'physical_product',
    'food_and_drink_or_edible_garden': 'food_or_garden',
    'drink_or_food': 'food_or_garden',
    'commercial_food_offer': 'food_or_garden',
    'fixed_film_release': 'recorded_work',
    'music_recording': 'recorded_work',
    'published_board_game_mechanics': 'closed_game',
    'closed_trick_taking_memory_or_family': 'closed_game',
    'fixed_answer_party_game': 'closed_game',
    'competitive_score_game': 'closed_game',
    'explicit_commercial_garments': 'physical_product',
    'named_physical_household_goods': 'physical_product',
    'specific_assembled_jigsaw': 'physical_puzzle_or_toy',
    'literal_single_author_fiction': 'fiction_publication',
    'professional_food_produce': 'food_or_garden',
}

BOOK_CONTEXT = words(r"livres?|tome[s]?|roman[s]?|film[s]?|trilogie|saga|edition[s]?|collector|publier|integrale|aventure[s]? de fantasy|romance")
BOOK_FORMAT = words(r"epub|papier|broch\w*|relie\w*|couverture[s]?|ex.libris|exemplaire[s]?")

EDITION = re.compile(r"\b(?:tome|t\.|book|volume|vol\.|issue)\s*([1-9][0-9]?)\b")
PUBLISHED_MEDIUM = words(r"livres?|roman[s]?|manga[s]?|manhwa|webtoon|comics?|bande dessinee|album[s]?|broch\w*|relie[s]?|papier|imprime[es]?|hardcover|softcover|paperback|ebook|e.book|epub|d[eé]dica\w*|couverture[s]?|chapitres?")
EDITION_GENERIC = set("tome format volume papier edition numerique collector dernier chapitre aventures histoires projet histoire tirage livres livre saga serie lectures ultime nouveau nouveaux lance campagne soutien precommande".split())

def series_witness(head, offers, normalize):
    # A generic volume number alone may refer to a book bundled with another
    # product. Require the number in the campaign heading and the same issue
    # in the creator's reward details plus a specific shared title token.
    if not (number := EDITION.search(head)):
        return None
    title_words = set(re.findall(r"[^\W\d_]{5,}",head)) - EDITION_GENERIC
    for offer in offers:
        title = normalize(' '.join(offer['titles']))
        for idx, raw in enumerate(offer['paragraphs'],1):
            t = normalize(raw)
            volume=EDITION.search(t)
            if volume is None or volume[1]!=number[1]:
                continue
            if (not PUBLISHED_MEDIUM.search(t+' '+title+' '+head)
                    or not (title_words & set(re.findall(r"[^\W\d_]{5,}",t)))):
                continue
            return ('numbered_fiction_issue',(0,number),[(offer['position'],offer['id'],idx,raw,volume.group(),None,offer['titles'])])
    return None


def decide(original, normalize):
    offers = original.get('reward_details') or []
    head = normalize(original['title'] + ' ' + original['pitch'])
    about = [normalize(p) for key in ('description','description_funding')
             for p in original['fields'][key]['paragraphs']]
    offer_index = [(offer,normalize(' '.join(offer['titles'])),
                    [(raw,normalize(raw)) for raw in offer['paragraphs']]) for offer in offers]
    full = ' '.join([head, *about, *(title+' '+' '.join(text for _,text in paras) for _,title,paras in offer_index)])
    if any(pattern.search(full) for pattern in (ALIAS, MORE_HOLDS, UNDISCLOSED_FORMAT, EXTRA, GAME_GUARD)):
        return None
    candidates = []
    guard_non_game = bool(REGIONAL_OR_PLAYABLE.search(full))
    book_context = bool(BOOK_CONTEXT.search(head))
    for label, (thing, use) in (FORMATS | EXPLICIT).items():
        if label not in GAMES and label != 'published_board_game_mechanics' and guard_non_game:
            continue
        lead = next(((pos, hit) for pos, part in enumerate([head, *about[:4]]) if (hit := thing.search(part))), None)
        reward_witnesses = []
        for offer,title,paragraphs in offer_index:
            reward_named=thing.search(title)
            use_context=book_context and label in ('specified_fiction_edition','physical_comic')
            if not (lead or reward_named or use_context):
                continue
            for position, (raw,paragraph) in enumerate(paragraphs,1):
                if len(paragraph)<20:
                    continue
                primary=thing.search(paragraph)
                corroboration=use.search(paragraph if lead else paragraph+' '+title)
                language=PACK_PART.search(paragraph)
                if use_context and primary and corroboration and BOOK_FORMAT.search(paragraph):
                    lead=lead or (0,primary)
                if (lead and corroboration and (primary or reward_named or language)
                        or primary and corroboration and reward_named):
                    witness = (offer['position'],offer['id'],position,raw,primary.group() if primary else None,
                               corroboration.group(),offer['titles'])
                    reward_witnesses.append(witness)
                    break
        if not reward_witnesses or (not lead and len(reward_witnesses)<2):
            continue
        candidates.append((label,lead,reward_witnesses))
    families = {FAMILY.get(label,label) for label, _, _ in candidates}
    if not candidates and not guard_non_game:
        return series_witness(head, offers, normalize)
    if len(families) != 1:
        return None
    return max(candidates, key=lambda rule: (rule[1] is not None, len(rule[2])))
