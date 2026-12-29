"""Recognize clear campaign subjects corroborated by their original rewards."""
from closed_offer import words
from bound_deliverable import REGIONAL_OR_PLAYABLE
from reward_anchors import GAME_GUARD

HEADING = {
    "headed_fiction_release": (
        r"roman (?:jeunesse|illustre|graphique|fantasy|de fantasy|de science.fiction|historique|policier|fantastique|de contes)|"
        r"romantasy|roman de [a-z]+|manga(?:s)?(?: edition| collector| en francais)|"
        r"trilogie (?:de fantasy|de romans|romanesque)|duologie (?:de |en )?(?:fantasy|romance|collector|science.fiction|romantasy)|"
        r"titre de (?:mon|notre) roman|publier (?:un |mon |notre |ce )?roman|"
        r"premier roman|recueil (?:de nouvelles|de contes|de poemes)",
        r"broch\w*|relie\w*|dedicac\w*|format (?:epub|papier|numerique|livre)|exemplaire[s]? (?:du livre|du roman|papier)|"
        r"livre[s]? imprime\w*|marque.page|editi\w*",
    ),
    "headed_film_release": (
        r"un (?:film|court.metrage|long.metrage)|court.metrage de|tournage (?:du|de mon|de notre) film|"
        r"le film (?:d.animation|documentaire|de fin d.etudes)|mon premier film|"
        r"documentaire (?:sur|de)|film de [a-z]+ [a-z]+|campagne pour le film",
        r"avant.premiere|dvd|blu.ray|projection|generique|tournage|copie numerique du film|scenes? coupees|"
        r"acces (?:au film|a la video)|lien (?:du film|de visionnage)",
    ),
    "headed_explicit_music_release": (
        r"notre premier album|mon premier album|nouvel album|premier album musical|enregistrement (?:de mon|de notre|du) album|"
        r"(?:mon|notre) (?:nouveau|nouvel) (?:disque|album|ep)|production (?:du|de notre) disque",
        r"cd|vinyle|album en numerique|telechargement|une place pour|deux places pour|livret|mastering|mp3|wav|concert",
    ),
    "headed_local_cafe_or_bookstore": (
        r"(?:cafe.librairie|librairie.cafe|cafe.manga|cafe.solidaire|cafe.creatif|cafe.velo|cafe associatif|cafe.parent|"
        r"cafe.poussette|salon de the|coffee.shop) (?:a |au |aux |de |d.|en |dans |du |engage|independant)|"
        r"(?:ouverture|reouverture|creation|sauvons|soutenir) (?:de |d.|du |notre )?(?:une |un |du |la |le |notre )?"
        r"(?:librairie|cafe|boulangerie|epicerie|restaurant|atelier de ceramique)",
        r"boissons?|patisserie|degustation|au cafe|dans le cafe|retirer en boutique|l.inauguration|dans la librairie|"
        r"en librairie|gouter pour|chez nous|sur place|menu[s]? (?:deux|complet|offert)|un repas",
    ),
    "headed_cosmetic_or_clothing": (
        r"marque (?:de |eco.responsable de |specialisee en )?(?:joaillerie|bijoux|cosmetiques|maquillage|vetements|pret.a.porter|lingerie)|"
        r"collection (?:de |capsule de )?(?:vetements|bijoux|tee.shirts|robes|t.shirts|pret.a.porter)|"
        r"lancement (?:de notre|d.une) gamme de (?:soins|maquillage|cosmetiques)|"
        r"cosmetique (?:naturelle|essentielle)|huile pour le corps|culottes? menstruelles?",
        r"(?:[0-9]+\s*(?:ml|cl)\b|\bcoton\b|\bflacons?\b|tissu|taille[s]? (?:au choix|s|m|l|xl)|sur.mesure|"
        r"sac (?:en bois|en toile|en cuir)|cadeau artisanal|bagues?|colliers?|bracelets?|soins?|serum|creme|pantalons?)",
    ),
    "headed_computer_game": (
        r"jeu[x]? vid[eé]o|jeu[x]? pour (?:windows|steam|pc|mac|android|ios)|"
        r"jeu[x]? (?:sur|pour) (?:steam|playstation|nintendo switch|xbox)|"
        r"(?:video game|videogame) (?:for|a|by|on)|developpement du jeu video",
        r"steam|keys?|cle[s]? (?:steam|du jeu)|version (?:pc|mac|windows|android|ios|num[eé]rique)|"
        r"telechargement|demo jouable|acces anticipe|digital copy|online multiplayer|copie (?:du jeu|numerique)",
    ),
    "headed_printed_art_edition": (
        r"livre[s]? (?:d.art|de photographie[s]?|documentaire|de cuisine|de recettes|de poesie)|"
        r"beau livre (?:de|du|sur)|album (?:de bande[s]? dessinee[s]?|de bd|photographique)|"
        r"(?:artbook|photo.book) (?:de |sur |d[.])|\b(?:revue litteraire|magazine independant|recueil de poesie)",
        r"livre|reliure|dedicac\w*|exemplaire|imprime\w*|format (?:a4|a5|a3|papier)|tirage|"
        r"livr\w* (?:du livre|de la revue)|pages?|edition|illustration",
    ),
    "headed_real_public_event": (
        r"festival (?:du film|de la bande dessinee|de bahut|de musique|de danse|de cinema|d.illustration|de photo)|"
        r"concert (?:de |du |a |live |au )|projection (?:a |au |du |de |en )|"
        r"(?:spectacle|representation) (?:de danse|de theatre|de cosplay|de marionnettes)|"
        r"comedie musicale (?:a|de|au)|salon (?:litteraire|du livre|de la photographie)",
        r"billet[s]?|place[s]? (?:pour|a)|invitation (?:pour|a)|repas (?:pris en charge|du festival)|"
        r"programmation|concert|spectacle|festival|cinema|projection|theatre|representation",
    ),
}
HEADING = {label:(words(what),words(reward)) for label,(what,reward) in HEADING.items()}

MENTION = words(
    r"figurines?|escarmouches?|campagne (?:pour le jeu|de jeu)|cartes? de regions?|jeu[x]? avec meneur|"
    r"financement (?:double|sur kickstarter|sur gamefound)|en parallele sur kickstarter|late pledge"
)


def decide_heading(entry, normalize):
    offers = entry["reward_details"]
    campaign = [
        entry["title"] + " " + entry["pitch"],
        *entry["fields"]["description"]["paragraphs"],
        *entry["fields"]["description_funding"]["paragraphs"],
    ]
    text = normalize(" ".join([*campaign, *(p for offer in offers for p in offer["paragraphs"])]))
    if any(pattern.search(text) for pattern in (REGIONAL_OR_PLAYABLE, MENTION)):
        return None
    possible_tabletop = bool(GAME_GUARD.search(text))
    results = []
    normalized = [normalize(p) for p in campaign]
    for label, (subject_pattern, reward_pattern) in HEADING.items():
        if possible_tabletop and label != "headed_computer_game":
            continue
        if possible_tabletop and words(r"jeu[x]? de roles? (?:sur table|papier)|tabletop|dnd|ttrpg|hexcrawl").search(text):
            continue
        lead = next(((i, match) for i, paragraph in enumerate(normalized[:4])
                     if (match := subject_pattern.search(paragraph))), None)
        if lead is None:
            continue
        witnesses = []
        for offer in offers:
            for index, paragraph in enumerate(offer["paragraphs"], 1):
                if (match := reward_pattern.search(normalize(paragraph))) and len(paragraph)>=18:
                    witnesses.append((offer["position"], offer["id"], index, paragraph, match.group(), None, offer["titles"]))
                    break
        if witnesses:
            results.append((label,lead,witnesses))
    return max(results,key=lambda result:len(result[2])) if len(results)==1 else None
