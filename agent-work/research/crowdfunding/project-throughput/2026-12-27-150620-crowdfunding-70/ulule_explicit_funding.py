"""Credit published creator funding statements identifying the proposed deliverable."""
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys


class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def clean(value):
    parser = Text()
    parser.feed(value or "")
    return " ".join(" ".join(parser.parts).replace("’", "'").split())


protect = re.compile(
    r"\b(?:jeu[x]? de r[oô]le|rôlist\w*|jdr|ttrpg|rpg\w*|role.?play\w*|"
    r"dnd|d&d|donjons?|cartograph\w*|hexagon\w*|hexcrawl\w*|"
    r"sur une grille|jeu de plateau|jeu de soci[eé]t[eé]|jeu de cartes|"
    r"meneurs? de jeu|ma[iî]tre de jeu|"
    r"carte du monde|carte de la r[eé]gion|carte d[eu] jeu|"
    r"ateliers? de jeux|jeu[x]? (?:vid[eé]o|narratif|interactif)|"
    r"parties de jeu|lancer les d[eé]s|figurines?|livres?.jeux?|"
    r"d[eé]s de jeu|jeu de simulation|r[eè]gles du jeu|"
    r"jeu [aà] t[eé]l[eé]charger|choisis la suite|"
    r"carnet de qu[eê]tes|escape game|campagne de jeu|"
    r"scenario pack|character sheets?|playing cards|board game|"
    r"gamebook|interactive (?:book|fiction)|"
    r"contreparties? exclusives? (?:pour|incluant) le jeu)\b", re.I
)
ACTION = (
    r"(?:servir\w* [àa]|permettr\w* (?:de|d')|destin[ée]\w* [àa]|"
    r"consacr[ée]\w* [àa]|finan[çc]\w*|payer|"
    r"montant collect[ée]\w*|r[ée]colt\w*|"
    r"fonds? (?:seront|sera|pour)|gr[aâ]ce [àa] vos contributions|"
    r"budget (?:sera|servira|de)|"
    r"faire imprimer|aidez.nous [àa]|nous aider [àa]|"
    r"nous recherchons des fonds|financi[eè]rement)"
)
TYPES = {
    "frais de tirage et production d'une publication": (
        r"impression (?:de|du|des)|tirage (?:de|du)|imprimer|"
        r"faire imprimer|[ée]diter|reliure (?:du|de)|"
        r"publication (?:du|de)|sortie (?:du|de)",
        r"roman\w*|recueil\w*|livres? (?:pour enfants|jeunesse|de recettes|de po[ée]sie)|"
        r"bande dessin[ée]e|manga\w*|album\w* jeunesse|livres? illustr[ée]\w*|"
        r"ouvrages? (?:de po[eé]sie|illustr[ée]\w*)|livres? de photographie|"
        r"[ée]dition papier|magazine\w*|"
        r"bulletin municipal|revue (?:photograph\w*|litt[eé]raire)|biograph\w*",
    ),
    "tournage, montage ou diffusion d'une œuvre audiovisuelle": (
        r"montage|filmer|tournage|sonorisation|[ée]talonnage|"
        r"sous.titrage|post.production|location (?:du|de) mat[eé]riel|"
        r"cachets?|salaires?|produire|production|r[ée]aliser",
        r"documentaire|court.m[ée]trage|long.m[ée]trage|film d'animation|"
        r"film documentaire|court film|web.s[ée]rie|projection du film|"
        r"s[ée]rie documentaire|dessin anim[eé]",
    ),
    "enregistrement ou pressage d'une parution musicale": (
        r"enregistr\w+|press\w+|mixage|mastering|"
        r"montage|studio|musiciens?|produire|production",
        r"album (?:de musique|de chansons|musical|studio)|"
        r"disque vinyle|premier album|premier ep|album vinyle|"
        r"cd audio|concert enregistr[eé]|album de [a-z]+ chansons|"
        r"vinyles?|album de jazz",
    ),
    "équipement et fonctionnement d'une structure physique": (
        r"achat|acheter|mat[eé]riel|[ée]quipement|travaux|"
        r"am[ée]nag\w+|installation|construction|r[ée]nov\w+|"
        r"r[ée]parer|refaire|loyer|d[ée]m[ée]nag\w+|"
        r"t[ée]l[ée]consultations?",
        r"cabinet m[ée]dical|centre de soins|refuge pour animaux|"
        r"potager[ s]|ferme (?:p[ée]dagogique|urbaine|solidaire)|"
        r"jardin partag[ée]|cuisine solidaire|food truck|boutique solidaire|"
        r"biblioth[èe]que scolaire|ateliers? de couture|fournil|"
        r"[ée]picerie (?:locale|solidaire|bio)|"
        r"cabine de peinture|couveuse[s]?|po[êe]le [àa] bois|"
        r"cour d'[ée]cole|terrain de sport|chambre froide|"
        r"salle (?:de spectacle|de concert|de soins)|"
        r"concerts? solidaires?|"
        r"march[ée] (?:de producteurs|local|couvert)|"
        r"clinique v[ée]t[ée]rinaire|four de boulangerie",
    ),
    "fabrication d'un objet domestique identifiable": (
        r"fabric\w+|produc\w+|assembl\w+|manufact\w+|"
        r"faire fabriquer|cr[ée]er|usin\w+|"
        r"premi[eè]re s[ée]rie|mat[ée]riaux|pr[ée].command\w+",
        r"brosses? [àa] dents|savons? artisanaux?|savon saponifi[eé]|"
        r"gourdes? r[ée]utilisables?|tasses? isothermes?|"
        r"sacs? (?:en cuir|[àa] dos|de couchage)|chaussures?|"
        r"chaussettes?|bijoux en |bracelets? en |"
        r"bougies? (?:parfum[ée]\w*|artisanales?)|"
        r"v[ée]los? [ée]lectriques?|panneaux photovolta[iï]ques?|"
        r"lampes? solaires?|filtres? [àa] eau|"
        r"t[ée]l[ée]phones? reconditionn[ée]\w*",
    ),
}
TYPES.update({
    "mobilité et participation à un événement sportif physique": (
        r"acheter|achat|payer|financer|régler|couvrir|prise en charge|"
        r"location|réparer|inscriptions?|déplacement|transport|"
        r"hébergement|rembourser|frais|logistique|préparer|entraînement",
        r"(?:course|raid|expédition|randonnée) (?:solidaire|pédestre|cycliste|à vélo|"
        r"en mer|à pied|de montagne|à la voile)|"
        r"tournoi de (?:foot(?:ball)?|rugby|judo|basket(?:ball)?|handball|"
        r"volley|tennis|karaté|judo|boxe)|"
        r"4l trophy|participation (?:au|à un) marathon|"
        r"championnats? (?:de France|d'Europe|du monde) de (?:judo|"
        r"karaté|taekwondo|natation|cyclisme|athlétisme)|"
        r"traversée (?:de|du|des) (?:l'Atlantique|France à vélo|Alpes à pied)|"
        r"randonnée à vélo|sortie scolaire|classe de neige",
    ),
    "soins et achat de matériel pour un service social concret": (
        r"payer|acheter|achat|financer|acquisition|réaliser|"
        r"frais|travaux|rembourser|permettre|équiper|distribution|"
        r"fournir|régler|déplacement|aménager|coût|rénover",
        r"fauteuils? roulants?|matériel médical|"
        r"opération (?:médicale|chirurgicale)|"
        r"aides? auditives?|prothèse auditive|"
        r"frais vétérinaires|abri pour chiens?|"
        r"stérilisations? (?:des|de) chats?|"
        r"repas (?:aux|pour les) (?:sans.abri|enfants|étudiants)|"
        r"distribution alimentaire|"
        r"fournitures? scolaires?|"
        r"livres scolaires?|"
        r"équipement (?:des enfants|de l'école|scolaire)|"
        r"microcrèche|accueil de jour|rénovation de l'école|"
        r"reboisement|plantation d'arbres|cuisine collective|"
        r"(?:cabinet|centre) (?:dentaire|médical)|"
        r"soigner (?:les|des) animaux|protection des oiseaux",
    ),
    "exposition ou spectacle dans un lieu réel": (
        r"payer|acquérir|acheter|achat|imprimer|publication|"
        r"produire|cachets?|transport|location|salle|préparer|frais|"
        r"costumes?|décors?|encadrement|accrochage|billets?|"
        r"tirages?|répétitions?|inauguration",
        r"exposition (?:photo\w*|de peintures?|de dessins?)|"
        r"représentations? théâtrales?|spectacles? de (?:danse|"
        r"marionnettes?|cirque|théâtre)|concert (?:de jazz|classique|"
        r"de piano|solidaire)|tournée (?:de concerts?|musicale)|"
        r"représentation de (?:la pièce|l'opéra)|"
        r"festivals? (?:de théâtre|de danse|de cinéma|du court.métrage|"
        r"de musique|de jazz)|"
        r"spectacles? vivants?|théâtre en plein air|"
        r"pièce de théâtre|salon du livre",
    ),
})
rules = [(rule, re.compile(operation, re.I), re.compile(item, re.I))
         for rule, (operation, item) in TYPES.items()]
purpose = re.compile(r"\b" + ACTION + r"\b", re.I)


def classify(row):
    if row.get("status") != "retrieved" or not row.get("native_id") or not row.get("launch_utc"):
        return None
    description, funding = (clean(row.get(k)) for k in ("campaign_description", "campaign_uses"))
    title = clean(row.get("title")) + " " + clean(row.get("pitch"))
    if protect.search(" ".join((title, description, funding))):
        return None
    for field, text in (("campaign_uses", funding), ("campaign_description", description)):
        for marker in purpose.finditer(text):
            segment = text[marker.start():marker.end() + 210]
            if re.search(r"première campagne|nos deux premiers|précédente campagne|autres contreparties|en plus ou", segment, re.I):
                continue
            for rule, operation, item in rules:
                if not (work := operation.search(segment)):
                    continue
                found = item.search(segment)
                if not found and field == "campaign_uses":
                    found = item.search(title)
                if not found:
                    continue
                result = {k: v for k, v in row.items()
                          if k not in ("campaign_description", "campaign_uses")}
                result.update(status="excluded_explicit_non_target_offer",
                              rule=rule, funding_field=field, budget_action=marker.group(),
                              operation=work.group(), object=found.group(), source_excerpt=segment)
                return result
    return None


def main():
    infile, outfile, metrics = map(Path, sys.argv[1:4])
    counts = Counter()
    with infile.open() as input_file, outfile.open("w") as out:
        for line in input_file:
            counts["input"] += 1
            if result := classify(json.loads(line)):
                counts[result["rule"]] += 1
                print(json.dumps(result, ensure_ascii=False), file=out)
    metrics.write_text(json.dumps(counts, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
