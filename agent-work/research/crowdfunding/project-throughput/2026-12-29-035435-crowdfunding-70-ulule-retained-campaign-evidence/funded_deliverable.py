"""Specific non-tabletop work, output or purchase directly described by campaign owners."""
import re

RULES = {
    "film_production": (
        r"(?:court|long)[ -]?metrages?|documents? filmiques?|projet de documentaire|films? documentaires?|web[ -]?series?|clip musical",
        r"tournage|montage|etalo[nm]nage|cachets? des comediens|costumes|locations? des? materiels?|frais de regie|post[ -]?production",
    ),
    "fixed_publication": (
        r"bande[s]? dessinee[s]?|fanzines?|romans?|poemes?|recueil[s]? de|bd|(?:livre|album) (?:illustre|jeunesse|photo|autobiographique|de cuisine)|roman graphique|magazine|zine|livre ecrit|le manuscrit",
        r"impression(?! de (?:faire|fabriquer|voir|croire|vivre|rever|connaitre|vouloir|devoir|pouvoir)| d.avoir)|frais d.edition|d.imprimer|faire imprimer|reliure|a l.imprimeur|tirage(?! au sort)|mise en page|correction.{0,30}texte|frais de publication",
    ),
    "audio_production": (
        r"(?:album|disque|single|ep) (?:musical|de chansons|rock|jazz|studio|a enregistrer|en autoproduction)|enregistrer.{0,30}(?:album|ep|chanson|disque)|(?:premier|second|nouvel|nouveau|nouvelle|prochain) (?:album|disque|single|ep)|notre groupe de musique|concert enregistre",
        r"enregistr\w+|mixage|masteris\w+|mastering|pressage|fabrication des cd|studio|edition musicale",
    ),
    "live_show": (
        r"sc[eé]n[eé]s? de theatre|pieces? de theatre|spectacle(?:s)? (?:de|musical|vivant)|compagnie de (?:danse|theatre)|association theatrale|notre spectacle|comedie musicale|festival (?:de |d.|du )?(?:danse|cirque|theatre|avignon|cinema|musique)|un concert|notre concert|concert symphonique",
        r"cachets?|auteurs? en residence|residences? artistiques?|locations? (?:de salles?|de la salle|du lieu|du theatre)|costumes|scenograph\w+|decors?|enseignes lumineuses|frais techniques|repetitions|regisseurs?",
    ),
    "food_production": (
        r"biscuits? artisanaux?|biscuits? pour (?:chiens|chats)|biscuiterie|sauces? epicees?|recettes? de (?:confiture|patisserie)|marque de (?:biscuits|epices|the)|gamme (?:de |d.)?(?:biscuits|boissons|confitures?|sauces?|plats? cuisines?)|brasserie artisanale|boissons? artisanales?|vins? (?:naturels?|bio|avec des etiquettes)|producteur de (?:vin|fromage)|coffrets? (?:de chocolats?|gourmands?|aperitifs?)|chocolaterie",
        r"mati[eè]res premieres|emballage[s]?|bouteilles?|microbrasserie|produits alimentaires|conditionnement|frais de fabrication|premiere production|production alimentaire|ustensiles?",
    ),
    "facility": (
        r"restaurant|boulangerie|patisserie|salon de (?:the|coiffure)|friperie|librairie|moulin|cafe associatif|gite|riad|centre (?:medic|equestre)|refuge (?:pour |animalier)|cabinet medical|atelier de (?:ceramique|poterie)|epicerie|restaurant|salle de (?:concert|danse)|bar a",
        r"travaux|renovation|amenagement|materiel de cuisine|installation electrique|plomberie|equipement de cuisine|mobilier|vitrine refriger\w+|ventilation|four (?:a bois|professionnel|a pain)|loyer",
    ),
    "transport_or_assistance": (
        r"stage (?:infirmier|humanitaire|a l.etranger|a montreal)|stage infirmiere|voyage (?:scolaire|humanitaire|linguistique)|transport (?:solidaire|social)|popote solidaire|repas (?:suspendus|solidaires|aux sans.abri)|prise en charge des (?:chats|chiens)|orphelinat|aide alimentaire|epicerie solidaire|animaux (?:abandonnes|blesses)",
        r"billets? (?:d.avion|de train)|frais (?:de (?:logement|transport|deplacement|scolarite|stage)|veterinaires)|logement|vehicule|carburant|minibus|vaccins|croquettes|depart|nourriture des animaux|produits de premiere necessite",
    ),
    "consumer_goods": (
        r"(?:marque|gamme|collection) (?:de |d.)?(?:savons?|bougies?|vetements?|chaussures?|sacs?|maillots?|bijoux|cosmetiques?|soins pour la peau|tee.shirts?)|savonnerie|savon artisanal|bijoux faits main|customis\w+.{0,20}(?:sneakers?|chaussures?)|sneakers? customis\w+|uniformes? sur mesure|gamme de cuir",
        r"mati[eè]res premieres|emballage|etiquet\w+|machines? (?:a coudre|a broder|de decoupe)|aerographe|stock de demarrage|premiers stocks|production (?:initiale|des vetements)|achat des tissus|couturi\w+|couts de confection|couts? de fabrication",
    ),
}
RULES = {label: (re.compile(r"\b(?:" + item + r")\b"), re.compile(r"\b(?:" + use + r")\b"))
         for label, (item, use) in RULES.items()}

INTENT = re.compile(
    r"\b(?:financ\w*|particip\w*|lanc\w*|offr\w*|realis\w*|enregistr\w*|produi\w*|publi\w*|propos\w*|couv\w*|"
    r"premier|premiere|nouve\w*|ouvrir|achete\w*|investir|livr\w*|mon|ma|mes|nos|notre|ouvr\w*|"
    r"projet|ceci|ce|cette|nous|sout\w*|votre|achat|edition)\b"
)
FUNDS = re.compile(
    r"\b(?:budget|frais|cout(?:e|s|era|ent)?|fonds|argent|contribution[s]?|financ\w*|achat|ach[eè]t\w*|"
    r"investir|paiement|acquisition|louer|location|depenses?|collecte|servir[ao]\w*|permettr[ao]\w*)\b|\d\s*(?:€|euros?)"
)

def evidence(about, funding, norm):
    output = [norm(p) for p in about[:16]]
    expenses = [norm(p) for p in funding[:18]]
    matches = []
    for label, (product, use) in RULES.items():
        first = next(((row, m.group()) for row, p in enumerate(output)
                      if (row == 0 or INTENT.search(p)) and (m := product.search(p))), None)
        second = next(((row, m.group()) for row, p in enumerate(expenses)
                       if (m := use.search(p)) and FUNDS.search(" ".join(expenses[max(0, row - 1):row + 1]))), None)
        if first and second:
            matches.append(("verified_deliverable_" + label, first, second))
    return matches
