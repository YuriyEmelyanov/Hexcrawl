"""Find principal non-tabletop deliverables repeated in independent reward tiers."""
from closed_offer import words
from bound_deliverable import REGIONAL_OR_PLAYABLE
from reward_anchors import GAME_GUARD

REPEATED = {
    "recorded_film_reward": r"dvd (?:de notre|du|de mon) (?:film|court.metrage)|dvd du documentaire|"
    r"generique (?:du|de notre|de mon) (?:film|court.metrage)|projection (?:du|de notre) (?:film|court.metrage)|"
    r"sc[eé]nario (?:du|de notre) film dedica[cs]e",
    "recorded_music_reward": r"(?:album|disque) (?:en (?:mp3|cd|vinyle)|au format (?:mp3|vinyle)|au format numerique)|"
    r"telechargement (?:de l.album|du nouvel album|du nouvel ep)|cd (?:de notre|du nouvel) album",
    "fiction_edition_reward": r"(?:du|de mon|de notre|le|votre|ton|un) roman (?:dedicac\w*|imprime\w*|en (?:pdf|epub|broche|relie))|"
    r"(?:exemplaire|edition) (?:papier|broche\w*|relie\w*) (?:du|de mon|de notre) roman|"
    r"(?:roman graphique|bande dessinee) (?:imprime\w*|dedicac\w*|au format papier)",
    "live_stage_reward": r"(?:invitation|billet|places?) (?:pour|a) (?:la |le |une |notre )?"
    r"(?:representation (?:de la piece|du spectacle)|concert (?:de sortie|de lancement)|premiere (?:de la piece|du spectacle))",
    "food_preorder_reward": r"(?:[0-9]+|deux|trois|quatre|cinq|six|un) (?:pots? de miel|bouteilles? (?:de biere|de cidre)|"
    r"pains? d.epices|sachets? de cafe|tablettes? de chocolat|coffrets? de the)",
}
REPEATED = {name:words(pattern) for name,pattern in REPEATED.items()}

NAMED_FORMAT = {
    "recorded_film_reward": words(r"film|cinema|court.metrage|tournage|documentaire|projection|serie"),
    "recorded_music_reward": words(r"album|musique|chansons?|discograph\w*|disque|studio d.enregistrement|concert"),
    "fiction_edition_reward": words(r"roman|edition litteraire|publication litteraire|bande dessinee|recueil|anthologie"),
    "live_stage_reward": words(r"concert|piece de theatre|representation|spectacle|scene artistique"),
    "food_preorder_reward": words(r"miel|brasserie|biere|cafe|chocolat|cidre|apicult\w*|epicerie|torr[eé]fact\w*"),
}


def decide_repeated_format(entry, normalize):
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
    for label, pattern in REPEATED.items():
        lead = next(((i, match) for i, body in enumerate(campaign)
                     if (match := NAMED_FORMAT[label].search(normalize(body)))), None)
        if lead is None:
            continue
        witnesses = []
        for offer in offers:
            for index, paragraph in enumerate(offer["paragraphs"], 1):
                if match := pattern.search(normalize(paragraph)):
                    witnesses.append((offer["position"], offer["id"], index, paragraph, match.group(), None, offer["titles"]))
                    break
        if len({proof[1] for proof in witnesses if proof[1] is not None}) >= 2:
            results.append((label, lead, witnesses))
    return results[0] if len(results) == 1 else None
