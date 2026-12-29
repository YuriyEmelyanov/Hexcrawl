"""Use campaign headline, creator detail, and explicitly matching reward format."""
import re

FORMATS = {
    "fixed_print": {
        "heading": r"\b(?:livre[s]? photo\w*|livre[s]? de (?:cuisine|recettes|poesie|temoignages)|livre[s]? (?:pour enfants|jeunesse|illustre[s]?)|roman(?: jeunesse|s? historique|s? policier| d.aventure|s? fantastique)|(?:une?|mon|ma|premier|deuxieme|nouveau) (?:roman|livre|recueil|tome)|bande dessinee|album jeunesse|artbook|photobook|ouvrage (?:inattendu|illustre|historique|litteraire)|poetry collection|libro (?:ilustrado|infantil|de recetas)|gedichtenbundel|prentenboek|libro illustrato|fumetto)\b",
        "detail": r"\b(?:livre(?:s)?|ouvrage|roman|tome|album|exemplaires?|planches?|pages?|poemes?|poesie|recueil|sonnets?|illustrations?|photobook|edicion|libro|exemplaren|boek|fumetto)\b",
        "reward": r"\b(?:livre (?:papier|dedicace|numerique|broche|reli[eé])|un exemplaire|le livre|ebook|e.book|le roman|album cartonne|exemplaires?|album dedicace|photobook|copy of the book|libro firmado|libro en papel|hardcover book|papieren boek|exemplaar)\b",
    },
    "audiovisual": {
        "heading": r"\b(?:court[ -]?metrage|long[ -]?metrage|film documentaire|documentaire (?:animalier|musical|de voyage)|film d.animation|projet de film|web[ -]?serie|pilote de (?:la|notre) serie|short film|feature film|cortometraje|cortometraggio|kortfilm|pelicula documental)\b",
        "detail": r"\b(?:film|serie|realisation|tournage|documentaire|court.metrage|montage|projection|cortometraje|documental|filmopnames)\b",
        "reward": r"\b(?:le film|film en streaming|lien de visionnage|dvd|blu.ray|projection privee|projection du film|place[s]? pour la projection|acces au film|avant.premiere du film|screening|film download|ver la pelicula)\b",
    },
    "music_release": {
        "heading": r"\b(?:(?:enregistrer|enregistr\w+|production de|pressage du) (?:le |du |un |d.un |notre |mon )?(?:premier |second |nouveau )?(?:album|ep|cd|vinyle)|(?:album|disque) (?:de jazz|musical|en vinyle|de rock)|premier album|death metal ep|new single|nuevo disco|debuutalbum|album di canzoni)\b",
        "detail": r"\b(?:mixage|mastering|musique|enregistr\w+|chansons?|orchestre|musicien\w*|groupe|album|disque|studio|cd|vinyle|singles?)\b",
        "reward": r"\b(?:cd (?:physique|dedicace|signe)|album (?:physique|digital|dedicace|signe)|l.album|le vinyle|le cd|disque vinyle|vinyl pressing|vinyl copy|album download|descarga del disco|music cd|un cd)\b",
    },
    "performed_live": {
        "heading": r"\b(?:spectacle (?:de danse|de cirque|de marionnettes?|musical)|festival (?:de theatre|de musique|de danse|de films?|de cinema)|festival d.avignon|comedie musicale|piece de theatre|fete de la musique|classical concert|dance festival|obra de teatro|festival di teatro)\b",
        "detail": r"\b(?:scen[eé]|representation[s]?|spectacle[s]?|compagnie de theatre|troupe|programmation|concert[s]?|comediens?)\b",
        "reward": r"\b(?:places? de (?:concert|spectacle|theatre)|places? pour (?:le spectacle|la representation|le concert|le festival)|invitation (?:au spectacle|a la representation|au concert|au festival)|billet[s]? pour|concert ticket|ticket to the concert|entrada para el espectaculo)\b",
    },
}
PATTERNS = {
    k: {n: re.compile(v) for n, v in d.items()} for k, d in FORMATS.items()
}

def evidence(about, rewards, norm):
    lead = norm(about[0])
    creator = [norm(p) for p in about[1:12]]
    prizes = [norm(r) for r in rewards]
    out = []
    for label, criteria in PATTERNS.items():
        spec = criteria["heading"].search(lead)
        if not spec:
            continue
        detail = next(((idx, hit.group()) for idx, p in enumerate(creator, 1)
                       if len(p.split()) >= 9 and (hit := criteria["detail"].search(p))), None)
        reward = next(((idx, hit.group()) for idx, p in enumerate(prizes, 1)
                       if (hit := criteria["reward"].search(p))), None)
        if detail and reward:
            out.append((label, spec.group(), detail, reward))
    return out
