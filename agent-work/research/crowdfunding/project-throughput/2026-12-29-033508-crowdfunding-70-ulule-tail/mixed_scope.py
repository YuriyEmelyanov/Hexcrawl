"""Resolve specific superficially game-related campaigns by their named mechanics."""
import re

CORE = re.compile(
    r"\b(?:jeu[x]? de roles?|hexcrawl|hex[ -]crawl|hexagones?|hexagonal\w*|hexmaps?|"
    r"ttrpg|rpg|jdr|dnd|dungeon[s]? (?:and|&) dragon[s]?|cartograph\w*|role.?playing|rolist\w*|"
    r"osr|carte de (?:la region|regions?|monde)|map generator|carte hexagonal\w*)\b|\bd&d\b"
)

TYPES = {
    "fixed_tarot_or_oracle": (
        r"\b(?:cartes? d.oracle|tarot divinatoire|oracle divinatoire|oracle de guidance|un oracle.{0,30}cartes?|jeu de tarot|oracle.{0,20}jeu de cartes)\b",
        r"\b(?:tirages?|divination|guidance|intuition|developpement personnel|bien.etre|connaissance de soi|arcanes?|questions? sur soi|cartomancie|message de la journee)\b",
    ),
    "fixed_reflective_card_deck": (
        r"\b(?:cartes? d.autocoaching|cartes de yoga|cartes de questions|jeu de cartes de questions|jeu de cartes conversation|jeu de cartes sur les emotions|cartes outils de developpement personnel)\b",
        r"\b(?:conv\w+|developpement personnel|asanas?|postures|connaissance de soi|se reveler|mieux se connaitre|bien.etre|questions ouvertes|reflexion personnelle|empathie|creer du lien)\b",
    ),
    "explicit_digital_video_game": (
        r"\b(?:un jeu video|jeu video (?:d.aventure|independant|sur pc|mobile)|video game|jeu mobile)\b",
        r"\b(?:sur steam|jeux sur steam|switch|playstation|google play|app store|ios|windows|version pc|xbox|android|unreal engine|steam store|sur mobiles?|telecharg\w+|telechargeable)\b",
    ),
    "fixed_traditional_family_card_game": (
        r"\b(?:jeu de (?:7|sept|11|onze) familles|jeu de (?:plis|levees)|jeu des? (?:sept|7) familles|jeu d.apero memory|jeu de memo(?:ire)?|jeu de cartes familial pour apprendre la musique)\b",
        r"\b(?:decks?|paquets?|jeu traditionnel|reunir|collectionn\w+|former des familles|distribu\w+|paires?|memoris\w+|plis|lev[eé]es?|jouer en famille|cartes illustr\w+)\b",
    ),
    "physical_escape_room": (
        r"\b(?:escape game|escape room)\b",
        r"\b(?:ouverture (?:du|d.un|de notre)|dans (?:nos|des) locaux|une salle de jeu|location du local|notre salle|salle de jeu immersif|materiaux de decoration|taille des salles|location des salles|jeux d.evasion (?:dans|en))\b",
    ),
    "video_game_fixed_publication": (
        r"\b(?:edition|tome|manga|bande dessinee|guide deluxe|livre|fanzine)\b",
        r"\b(?:jeu video|jeux video|jeux sur consoles?|gaming|points de sauvegarde|mangas? (?:en|de|sur)|documentaire)\b",
    )
}
TYPES = {name:(re.compile(h),re.compile(b)) for name,(h,b) in TYPES.items()}
PRESS = re.compile(r"\b(?:impression|exemplaires?|tirage|reliure|imprima\w*|presse)\b")

def evidence(about, funding, norm):
    lead = norm(about[0])
    story = [norm(p) for p in about[1:21]]
    expenses = [norm(p) for p in funding[:16]]
    if CORE.search(" ".join([lead, *story, *expenses])):
        return []
    out = []
    for label, (heading, mechanic) in TYPES.items():
        spec = heading.search(lead)
        if not spec:
            continue
        if label == "video_game_fixed_publication" and not any(PRESS.search(x) for x in expenses):
            continue
        found = next(((i, m.group()) for i, p in enumerate(story, 1)
                      if len(p.split()) >= 8 and (m := mechanic.search(p))), None)
        if found:
            out.append((label, spec.group(), found))
    return out
