"""Surface pairs of a concrete form in the title and corroborating creator content."""
import json
import re
import sys
import unicodedata
from collections import Counter

pairs = {
    "Pre-school or youth programme": (r"\b(?:creche|pouponniere|garderie|assistantes maternelles|centre aere|maternelle|primaire|voyage scolaire|voyage de classe|sortie scolaire|sortie pedagogique)\b",r"\b(?:enfants?|scolair\w*|college|ecole|maternelle|classes?|parents?|educat\w*|jeunes?|eleves?|etudiant\w*|institut\w*|ouverture|stage|garderie|association\w*|voyag\w*)\b"),
    "Named humanitarian project": (r"\b(?:puits d.eau|forage d.un puits|eau potable|mission humanitaire|mission solidaire|orphelinat|aide aux refugies|solidarite refugies|refuge humanitaire|epicerie solidaire)\b",r"\b(?:enfants?|mission\w*|familles?|villages?|eau|pauvret\w*|entre.aide|reestructur\w*|solidair\w*|sanit\w*|traitement|ecoles?|ecolier\w*|sante|soutenir|denrees?|dons?|materiel|secours|logement|orphelin\w*)\b"),
    "Reforestation or agriculture": (r"\b(?:maraichage|ferme bio|ferme agroecologique|ferme pedagogique|potager urbain|jardin solidaire|jardin pedagogique|composteur|ferme urbaine|ferme maraichere|reboisement|plantation d.arbres|jardin partage|apiculture|ruches?|verger collectif)\b",r"\b(?:biologique|plant\w*|fleurs?|terre|engrais|legumes?|graines?|fruits?|agri\w*|veget\w*|foret|abeilles?|jardin\w*|compost\w*|cultiv\w*|permacultur\w*|verger|vergers|cultures?|rurale?|biodiversite|ruche|naturels?|environnement)\b"),
    "Renovation of historic site": (r"\b(?:restauration de (?:l.eglise|la chapelle|notre chapelle|l.orgue|notre orgue|l.abbaye|la facade|notre moulin|notre eglise)|renovation (?:du moulin|de la chapelle|de l.eglise)|sauvons (?:le chateau|l.eglise|le moulin|notre chapelle|notre eglise)|orgue historique|classement historique)\b",r"\b(?:monuments?|restaur\w*|renov\w*|patrimoine|travaux|pierres?|murs?|toits?|charpente|vitraux|facades?|historiques?|chantier\w*|batiment|ecles\w*|historique|chateau|chapelle|abbaye|moulin|cloches?|orgue)\b"),
    "Animal care": (r"\b(?:refuge animalier|refuge pour animaux|refuge pour chevaux|sauvetage de chevaux|refuge de chats|association feline|refuge canin|protection animale|sterilisation de chats|protection des chats|sterilisation des chats|sauvons (?:nos chevaux|les chiens|les chats)|sauvage en detresse)\b",r"\b(?:animaux|animal\w*|adoption\w*|protection|cheval|chevaux|chiens?|chats?|sauver|abandonnes?|detresse|sterilis\w*|veterin\w*|soins?|refug\w*|biodiversite|renards?|oiseaux)\b"),
    "Music concert or event": (r"\b(?:concert\w* (?:du|des|de)|festival de musique|festival de jazz|festival de rock|festival hip.hop|festival reggae|tournee musicale|concert\w* symphonique|concert\w* caritatif|concert\w* solidaire|tournee en france|chorale|chanteurs?)\b",r"\b(?:groupe|chant\w*|musiciens?|repetitions?|tournee|concert\w*|festival\w*|spectacle\w*|opera|femmes?|planche\w*|chorale|choristes?|orchestre|scenes?|musique|artist\w*|jazz|voix)\b"),
    "Rehabilitation or health assistance": (r"\b(?:fauteuil roulant|prothese auditive|prothese connectee|chien d.assistance|chien guide|imagerie medicale|don d.organe|centre equestre handicaps?|centre hospitalier|collecte medicale| materiel medical|appareil auditif|fauteuil adapte)\b",r"\b(?:medical\w*|patients?|handicap\w*|autonomi\w*|ambulanc\w*|readapt\w*|reeducat\w*|cancer|sante|chirurg\w*|soins?|materiel|enfants?|accompagn\w*|deficien\w*|sourd\w*|soutien)\b"),
    "Specific printed art or recipe book": (r"\b(?:livre de photographies|recueil photographique|photobook|monographie|manuel de recettes|livre de gateaux|livret de recettes|carnet de recettes|ouvrage culinaire|carnet de dessins|impression de mes dessins|recueil d.aquarelles?)\b",r"\b(?:dessins?|phot\w*|ouvrag\w*|aquarell\w*|impression|illustr\w+|exemplaires?|ecrit\w*|publicat\w*|cuisine|aliment\w*|recett\w*|culinaire|gourmand\w*|portrait\w*)\b"),
    "Specific furniture or household textile": (r"\b(?:mobilier en bois|meubles? en bois|tapisseries?|couverture en laine|draps en lin|draps en coton|linge de lit|linge de maison|couture (?:utile|responsable|ecologique)|mobilier urbain|meubles? recycles?|rideaux en lin|meubles? modulaires?)\b",r"\b(?:tissu\w*|meubles?|bois|recycl\w*|table|tables|chaises?|matelas|armoire|design\w*|chaud|chaleur|atelier\w*|francais\w*|durabl\w*|maison|domicile|fabriqu\w*|textiles?|lin|coton|laine|lit\w*)\b"),
    "Soap, candle or fragrance": (r"\b(?:bougies?|creme hydratante|parfum naturel|baume a levres|shampooing\w*|savons?|eau de toilette|lessive liquide|creme solaire)\b",r"\b(?:peau|naturel\w*|soins?|parfum\w*|artisanal\w*|vegan|cheveux|ecoresponsable|bio|cosmetique\w*|huiles?|savons?|lavage|lavant|lavantes?|creme\w*|ingredients?|formul\w*|senteurs|hydrat\w*|parfum\w*|douceur|beauté)\b"),
    "Restaurant or food retail": (r"\b(?:biscuiterie|pizza[s]? artisanales?|pizz(?:a|eria)|resto|restobus|restaurant solidaire|coffee shop|salon the|cafe librairie|creperie|sandwicherie|restaurant mobile|conserverie|glacier artisanal|fraises bio|miel artisanal|brasserie bio|depanneur alimentaire|boissons? originales?)\b",r"\b(?:ger\w*|crep\w*|restaurant|repas|petit.dejeuner|gateaux?|pain|gluten|patisseri\w*|biscuit\w*|ecoresponsable|levain|boulangerie|paysan\w*|brass\w*|malts?|houblon|biere|local\w*|restaurant|cantine|bio|recettes?|fromag\w*|chocolat\w*|epicerie|gourmand\w*|producteurs?|ingredients?|plats?|prepare\w*)\b")
}
hold = re.compile(r"\b(?:immers\w*|jeux?|joueurs?|game\w*|hex\w*|terrain de jeu|fiction interact\w*|cinematique interactive|park\w* a theme|ludi\w*|gamif\w*|fantas\w*|dungeons?|donjons?|magie|univers|aventure\w*|jeu de role|rpg|r[eé]edition|relance\w*|nouvelle version|itou|escape|interactive)\b", re.I)


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c))


patterns = [(kind, re.compile(title), re.compile(pitch)) for kind,(title,pitch) in pairs.items()]
counts = Counter()
for line in sys.stdin:
    row = json.loads(line)
    title, pitch = (fold(row[k]) for k in ("title", "pitch"))
    if hold.search(title+" "+pitch):
        continue
    for kind, title_re, pitch_re in patterns:
        if (a := title_re.search(title)) and (b := pitch_re.search(pitch)):
            print(json.dumps({**row, "selector_reason": kind, "matched_title": a.group(), "matched_pitch": b.group()}, ensure_ascii=False))
            counts[kind] += 1
            break
print(json.dumps(counts), file=sys.stderr)
