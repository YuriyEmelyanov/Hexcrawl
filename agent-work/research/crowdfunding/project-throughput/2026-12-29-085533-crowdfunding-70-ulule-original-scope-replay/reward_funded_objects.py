"""Decide scope using a concrete funding purpose and linked reward evidence."""
from closed_offer import words
from bound_deliverable import REGIONAL_OR_PLAYABLE
from reward_anchors import GAME_GUARD

PURPOSE = words(
    r"projet (?:consiste|vise|est de|est la creation|est l.ouverture|propose|est l.edition)|"
    r"objectif (?:de cette collecte|de la collecte|de la campagne|du financement|est de|est la production)|"
    r"lanc\w* (?:cette|une) campagne (?:pour|afin de)|participer au financement (?:du|de la|de notre|d.un)|"
    r"financement (?:servira|permettra|participatif (?:sert|a pour))|"
    r"argent (?:recolte|collecte|servira|permettra)|fonds (?:recoltes|collectes|serviront)|"
    r"collecte (?:servira|permettra|a pour but)|somme (?:recoltee|collectee)|"
    r"nous (?:voulons|souhaitons|allons) (?:publier|produire|ouvrir|creer|imprimer|realiser)|"
    r"je (?:souhaite|veux|compte) (?:publier|produire|ouvrir|creer|imprimer|realiser)|"
    r"pour nous aider a (?:ouvrir|produire|publier|imprimer|enregistrer|tourner|acheter)|"
    r"pour financer (?:la|le|les|notre|mon)|budget (?:previsionnel|du projet)|cette cagnotte (?:va|pour|permet|sert)"
)
FORMATS = {
    "funded_printed_fiction": (
        r"(?:impression|edition|publication|tirage|reimpression) (?:du|de mon|de ce|de notre|d.un) (?:roman|livre jeunesse|recueil|album jeunesse|livre illustre|manga|comic|webtoon)|"
        r"(?:publier|imprimer|editer) (?:mon|notre|le|un|son|ce) (?:premier |nouveau )?(?:roman|livre jeunesse|recueil|album jeunesse|manga|webtoon)|"
        r"(?:bande dessinee|notre roman|mon roman|notre album jeunesse) (?:en autoedition|en librairie|en version papier|en edition papier)",
        r"roman|livre (?:relie|dedicace|numerique|broche)|exemplaire (?:papier|imprime|dedicace)|manga|epub|isbn|bande dessinee|marque.page",
    ),
    "funded_recorded_film": (
        r"(?:tournage|realisation|production|post.production|montage|diffusion) (?:du|d.un|de mon|de notre|de ce) (?:court.metrage|long.metrage|film|documentaire)|"
        r"(?:tourner|realiser|produire) (?:un|le|ce|notre|mon) (?:court.metrage|long.metrage|film|documentaire)",
        r"projection|avant.premiere|dvd|generique|tournage|film|court.metrage|scenes? coupees|making.of",
    ),
    "funded_audio_album": (
        r"(?:enregistrement|pressage|mixage|mastering|production) (?:du|d.un|de notre|de mon) (?:album|ep|cd|vinyle|disque)|"
        r"(?:enregistrer|produire|presser) (?:un|le|notre|mon|ce) (?:nouveau |premier )?(?:album|ep|disque|vinyle)",
        r"album|disque|vinyle|mp3|cd|concert|livret|musical|studio",
    ),
    "funded_physical_venue": (
        r"(?:ouverture|amenagement|renovation|installation|reouverture) (?:d.un|d.une|du|de notre|de la) "
        r"(?:atelier|restaurant|librairie|cafe|boulangerie|mercerie|dispensaire|ecole|salle de danse|boutique|epicerie|ferme|salon de coiffure)|"
        r"(?:ouvrir|installer|equiper|renover) (?:un|une|mon|ma|notre) "
        r"(?:restaurant|librairie|cafe|boulangerie|mercerie|ecole|salle de danse|boutique|epicerie|ferme|salon de coiffure)",
        r"inauguration|degustation|au restaurant|places? (?:pour|a)|bons? d.achat|dans (?:la |notre )?boutique|au cafe|au salon|salle|ateliers?",
    ),
    "funded_live_performance": (
        r"(?:organisation|creation|production) (?:du|d.un|de notre|d.une|de la) (?:festival|concert|gala|spectacle|representation theatrale)|"
        r"(?:organiser|creer) (?:un|le|notre|ce) (?:festival|concert|gala|spectacle)|"
        r"(?:location de la salle|cachets? des artistes|location du theatre).{0,75}(?:festival|representation|spectacle)",
        r"invitations?|places?|billets?|spectacle|concert|festival|programme|representation|gala|sur place",
    ),
    "funded_consumer_product": (
        r"(?:fabriquer|produire|fabrication|production|commande) (?:des|de |de nos |nos|une gamme de|une premiere serie de|le premier lot de)\s*"
        r"(?:bouteilles|chaussures|chaussettes|jeans|savons|bijoux|cosmetiques|mobiliers?|lampes|couverts|sacoches|poteries|bougies|paniers|tasses)|"
        r"(?:lancement|creation) (?:de notre|d.une) (?:marque|gamme|collection) (?:de|d.)\s*"
        r"(?:vetements|cafe|the|sodas?|accessoires textiles|pret.a.porter|lingerie|meubles|bijoux|ceramiques|soins|cosmetiques)",
        r"coton|lin|laine|tissu|livraison|flacon|grammes?|centimetres?|[0-9]+\s*(?:g|ml|cm)\b|cuir|boutique|pack|etui|pochette|bois|ceramique",
    ),
    "funded_real_world_assistance": (
        r"(?:acheter|financer|distribuer|fournir) (?:du|des|de la|les|un lot de) "
        r"(?:fournitures scolaires|repas chauds|denrees alimentaires|materiel medical|materiel scolaire|paniers alimentaires|fauteuils roulants)|"
        r"(?:financer|installer|reparer) (?:un|une|le|la|des) (?:forage d.eau|puits d.eau|cantine scolaire|toiture d.ecole|ambulance|potager collectif)",
        r"benevol|association|rencontre|beneficiaires?|ecole|repas|visite|merci|contribution|don",
    ),
}
FORMATS = {label:(words(what),words(reward)) for label,(what,reward) in FORMATS.items()}

MULTIPLE = words(
    r"campagnes? (?:precedentes?|simultanees?)|participation commune|crowdfunding (?:prealable|precedent)|"
    r"late pledges?|contreparties? separees?|reconduction|relaunch|lancement (?:sur kickstarter|sur gamefound)|"
    r"figurines?|escarmouches?|cartes de regions?|hexagones?|cartes tactiques|jeu[x]? avec meneur"
)


def decide_funded_object(entry, normalize):
    offers = entry["reward_details"]
    campaign = [
        entry["title"] + " " + entry["pitch"],
        *entry["fields"]["description"]["paragraphs"],
        *entry["fields"]["description_funding"]["paragraphs"],
    ]
    text = normalize(" ".join([*campaign, *(p for offer in offers for p in offer["paragraphs"])]))
    if any(pattern.search(text) for pattern in (GAME_GUARD, REGIONAL_OR_PLAYABLE, MULTIPLE)):
        return None
    results = []
    normalized = [normalize(p) for p in campaign]
    for label, (object_pattern, reward_pattern) in FORMATS.items():
        lead = next(((i, match) for i, paragraph in enumerate(normalized)
                     if len(paragraph) <= 1900 and (match := object_pattern.search(paragraph))
                     and PURPOSE.search(paragraph)), None)
        if lead is None:
            continue
        witnesses = []
        for offer in offers:
            for index, paragraph in enumerate(offer["paragraphs"], 1):
                if (match := reward_pattern.search(normalize(paragraph))) and len(paragraph)>=22:
                    witnesses.append((offer["position"], offer["id"], index, paragraph, match.group(), None, offer["titles"]))
                    break
        if witnesses:
            results.append((label,lead,witnesses))
    return results[0] if len(results)==1 else None
