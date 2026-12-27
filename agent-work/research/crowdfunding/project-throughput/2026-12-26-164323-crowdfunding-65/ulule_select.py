"""Surface pairs of a concrete form in the title and corroborating creator content."""
import json
import re
import sys
import unicodedata
from collections import Counter

pairs = {
    "Music record": (r"\b(?:premier ep|nouvel ep|[1-9](?:e|er|eme) (?:ep|cd|album)|premier cd|nouveau cd|nouveau disque|clip video|clip musical|nouvel album|premier album|deuxieme album|dernier album|vinyle|album anniversaire|album solo|nouvel opus)\b",r"\b(?:enregistr\w+|musicien\w*|orchestre|groupe|chant\w*|musique|clip|mixage|compos\w*|instrument\w*|ecriture|vinyle|pressage|disque|album|concert|tournee|musicale?\w*|rock|jazz|chanson\w*|folk|piano)\b"),
    "Film": (r"\b(?:cortometraje|court.metrage|long.metrage|documentaire|cinema documentaire|docu.serie|web.serie|film documentaire)\b",r"\b(?:image\w*|camera|tourn\w*|film\w*|cadr\w*|ecran|montage|cine\w*|court.metrage|long.metrage|documentair\w*|fiction|scenar\w*|cortometraje|rodaje|produccion|series?)\b"),
    "Photography": (r"\b(?:livre photo|exposition photo|exposition photographique|photographies?|photographe|ouvrage photographique|portfolio photo)\b",r"\b(?:photograph\w+|images?|portrait\w*|tirage\w*|galerie|materiel|expos\w*|cliches?|objectif|boitier|appareil|camera|reportage)\b"),
    "Theatre, dance or circus": (r"\b(?:compagnie theatrale|spectacle vivant|comedie musicale|opera comique|theatre|piece de theatre|ecole de danse|studio de danse|festival de danse|cirque contemporain|ecole de cirque|spectacle de cirque)\b",r"\b(?:scene|theatr\w*|oper\w*|cirqu\w*|dans\w*|repetit\w*|comed\w*|rue|spectateurs?|spectacle\w*|public|troupe|compagnie|representation\w*|artiste\w*|creation|festival)\b"),
    "Book or periodical": (r"\b(?:recueil de poesie|recueil de poemes|magazine culturel|journal independant|livre de cuisine|livre de recettes|livre documentaire|carnet de voyage|livre photographique|livre jeunesse|librairie|livre pour enfants)\b",r"\b(?:librairie|livre|poeme\w*|poes\w*|recett\w*|auteur\w*|presse|periodique|lect\w*|impression|illustr\w+|phot\w*|exemplaires?|ouvrag\w*|ecrit\w*|enfants|publicat\w*|edition|libraires?)\b"),
    "Food or beverage": (r"\b(?:foodtruck|food truck|bar a chats?|fromagerie|cafeteria|salon de the|cafe associatif|cafe culturel|restaurant|cantine|boulangerie|patisserie|chocolaterie|epicerie|torr[eé]facteur|micro.brasserie|cave a bieres|biere artisanale|vins naturels|nappage|pate a tartiner|chocolats? artisanaux)\b",r"\b(?:cafe|cuisine|aliment\w*|degust\w*|repas|petit.dejeuner|gateaux?|pain|gluten|patisseri\w*|biscuit\w*|levain|boulangerie|paysan\w*|brass\w*|malts?|houblon|biere|local\w*|restaurant|cantine|bio|recettes?|fromag\w*|chocolat\w*|epicerie|gourmand\w*|producteurs?|ingredients?|plats?|prepare\w*)\b"),
    "Skin care or perfumery": (r"\b(?:shampoing\w*|deodorant\w*|savonnerie|savon solide|soin capillaire|creme de jour|rouge a levres|gel douche|cosmetiques?|laboratoire cosmetique|parfumerie|eau de parfum)\b",r"\b(?:peau|naturel\w*|soins?|parfum\w*|artisanal\w*|vegan|cheveux|ecoresponsable|bio|cosmetique\w*|huiles?|savons?|lavage|lavant|lavantes?|creme\w*|ingredients?|formul\w*|senteurs|hydrat\w*|parfum\w*|douceur|beauté)\b"),
    "Clothing, footwear or jewelry": (r"\b(?:vetements?|mode ethique|sneakers?|chaussures?|sacs? a dos|bijoux?|bonnets?|chaussettes?|lunettes?|culottes?|maillot(?:s)? de bain|tee.shirts?|t.shirts?|pantalons?|vestes?|pulls?|echarpes?|maroquinerie)\b",r"\b(?:port\w*|fabriqu\w*|mode|textile\w*|chic|cuir|coton|bambou|laine|sacs?|couleurs?|style|artisan\w*|matiere\w*|accessoires?|collections?|femmes?|hommes?|tissu\w*|design\w*|hallmarks?|chaussures?|bijoux?|vetements?|habill\w*|tarif|prix|confort)\b"),
    "Healthcare or animal-care venue": (r"\b(?:micro.creche|garderie|dispensaire|centre de soins|cabinet de naturopathie|maison de sante|cabinet medical|clinique veterinaire|refuge pour chats|refuge pour chiens)\b",r"\b(?:malades?|enfants?|personnes?|medecins?|maternelle|patients?|accueil|soins?|cabinet|animal\w*|chats?|chiens?|sauvetage|scolar\w*|sant\w*|materiel|hopital|therap\w*)\b"),
    "Sport participation or facilities": (r"\b(?:course a pied|marathon|semi.marathon|ultra.trail|tournoi de football|championnats? du monde|equipe cycliste|piscine municipale|club de rugby|terrain de basket|gymnase|salle d.escalade|skatepark|salle de sport|salle de bloc|championnat de france)\b",r"\b(?:sport\w*|courir|course\w*|salle|entrain\w*|competition\w*|championnat\w*|natation|cyclis\w*|velo|equipe|objectif|matches?|budget|inscription\w*|terrain\w*|club|rugby|football|sportif\w*)\b"),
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
