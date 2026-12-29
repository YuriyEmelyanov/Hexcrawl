"""Identify concrete funded formats in otherwise unresolved Ulule rewards."""
from closed_offer import words
from bound_deliverable import REGIONAL_OR_PLAYABLE
from reward_anchors import GAME_GUARD

FORMATS = {
    "recorded_film_campaign": (
        r"court.metrage|long.metrage|mini.serie|film documentaire|premier film|notre film|mon film|film de fin d.etudes|film d.animation|realisation du film|comedie horrifique|film a sketches",
        r"(?:votre|ton) nom (?:au|dans le) generique (?:du|de notre|de mon) film|"
        r"frais de tournage du film|participer (?:a|au) (?:un |une |le |la )?tournage (?:du|de notre) film|"
        r"(?:une|deux) invitations? (?:pour|a) (?:la )?(?:premiere|projection|avant.premiere) (?:du|de notre) film|"
        r"(?:un |le |votre )?dvd (?:du|de notre|de mon) film (?:dedicace|avec|ainsi|apres)|"
        r"(?:scenes coupees|making.of).{0,55}(?:du film|tournage)|"
        r"sc[eé]nario (?:du|de notre) film dedica[cs]e",
    ),
    "fixed_music_release": (
        r"(?:premier|nouveau|nouvel) (?:ep|album|disque)|album de chansons|enregistrement musical",
        r"album (?:en (?:cd|vinyle)|dedicace|numerique|physique)|telechargement (?:du|de l.) (?:disque|album|ep)|"
        r"(?:disque|cd|vinyle) (?:dedicace|signe)|livret (?:du|de l.) album",
    ),
    "installed_physical_space": (
        r"ouverture (?:du|de notre|d.un|d.une) (?:restaurant|cafe|salon|librairie|boutique|mercerie|atelier)|"
        r"amenagement (?:de notre|du|de la) (?:cafe|boutique|restaurant|librairie)|creer (?:un|une|notre) (?:cafe|restaurant|librairie)",
        r"(?:dans|a) (?:notre|la|le) (?:boutique|cafe|restaurant|librairie|mercerie)|"
        r"inauguration (?:de notre|du|de la) (?:boutique|cafe|restaurant|atelier)|"
        r"(?:un|deux) menus? (?:pour|au|complet)|(?:boisson|repas|diner) offert",
    ),
    "printed_literary_issue": (
        r"publication (?:du|de mon|de notre) roman|publier (?:mon|notre|ce) roman|"
        r"tome [0-9]+ (?:de mon roman|de notre saga)|(?:mon|notre|nouveau|premier) roman",
        r"(?:un|ton|votre) exemplaire (?:papier|dedicace|broche|relie)|"
        r"roman (?:au format|en version|version) (?:papier|brochee?|reliee?|numerique)|"
        r"le roman (?:dedicace|broche|relie)|version epub",
    ),
    "performed_stage_creation": (
        r"creation (?:du|d.un|de notre) spectacle|creation (?:theatrale|choregraphique)|piece de theatre|"
        r"spectacle (?:de danse|theatral|de marionnettes)",
        r"(?:deux|une|des|[0-9]+) places? (?:pour|au) (?:le |la |notre |ce )?"
        r"(?:spectacle|representation|premiere)|invitation (?:a la|au) (?:representation|spectacle|premiere)",
    ),
}
FORMATS = {name: (words(lead), words(reward)) for name, (lead, reward) in FORMATS.items()}


def decide_signed_format(entry, normalize):
    offers = entry["reward_details"]
    campaign = [
        entry["title"] + " " + entry["pitch"],
        *entry["fields"]["description"]["paragraphs"],
        *entry["fields"]["description_funding"]["paragraphs"],
    ]
    text = normalize(" ".join([*campaign, *(p for offer in offers for p in offer["paragraphs"])]))
    if GAME_GUARD.search(text) or REGIONAL_OR_PLAYABLE.search(text):
        return None
    results = []
    for label, (lead_pattern, reward_pattern) in FORMATS.items():
        lead = next(
            ((i, match) for i, paragraph in enumerate(campaign)
             if (match := lead_pattern.search(normalize(paragraph)))),
            None,
        )
        if lead is None:
            continue
        extras = []
        for offer in offers:
            for index, paragraph in enumerate(offer["paragraphs"], 1):
                match = reward_pattern.search(normalize(paragraph))
                if match:
                    extras.append((offer["position"], offer["id"], index, paragraph, match.group(), None, offer["titles"]))
                    break
        if extras:
            results.append((label, lead, extras))
    return results[0] if len(results) == 1 else None
