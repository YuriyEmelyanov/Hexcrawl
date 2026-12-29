"""Recognize explicitly financed physical production or deliverables from original statements."""
import re

FUNDS = re.compile(
    r"\b(?:la collecte (?:servira|permettra|financera)|le financement (?:servira|permettra|financera)|"
    r"la campagne (?:servira|permettra|financera)|les (?:dons|fonds|sommes|contributions) (?:serviront|permettront|financeront)|"
    r"votre (?:soutien|aide|contribution) (?:servira|permettra|financera)|"
    r"ce financement (?:servira|permettra|financera)|les sommes collectees (?:serviront|permettront)|"
    r"cette collecte (?:servira|permettra)|cela (?:permettra de|servira a) financer|"
    r"financement de l.achat|le poste le plus important du budget)\b"
)

PAIRS = {
    "live_equipment_or_installation": (
        r"\b(?:four de (?:poterie|ceramique)|four (?:a bois|professionnel|a pain)|defibrillateurs?|"
        r"machine a coudre|machine de couture|machine de decoupe|machines? a broder|"
        r"presse (?:a huile|typographique|a imprimer)|machine a espresso|machine a cafe|"
        r"camion[ -]cuisine|camion amenage|pompe a chaleur|materiel medical|materiel de cuisine|"
        r"instrument[s]? de musique|fournitures scolaires|materiel d.apiculture|serre agricole)\b",
        r"\b(?:achat|acquisition|acheter|acquerir|installation|equiper|renouvellement)\b",
    ),
    "live_printed_specific_edition": (
        r"\b(?:livre photo|livre photographique|photobook|manga|bande dessinee|roman graphique|poesie|"
        r"livre[s]? pour enfants|album jeunesse|livre (?:de recettes|de cuisine)|roman[s]? (?:historique|policier|fantastique|jeunesse)|"
        r"recueil de textes|recueil de poemes|volume d.illustrations|revue (?:culturelle|litteraire)|"
        r"nouvelle edition de .{4,70} exemplaires)\b",
        r"\b(?:impression du livre|impression de l.ouvrage|impression des livres|impression du roman|"
        r"impression de l.album|frais d.impression|imprimer le livre|premier tirage|"
        r"cout de fabrication de l.album|imprimeur|reliure de l.ouvrage|fabrication du livre)\b",
    ),
    "live_produced_audiovisual": (
        r"\b(?:film|serie animee|episode pilote|court.metrage|long.metrage|documentaire|"
        r"web.serie|video clip|clip musical)\b",
        r"\b(?:tournage (?:du|de notre|de ce|de la)|location de materiel de tournage|"
        r"post.production du film|monter le film|etalonner le film|achever le montage|"
        r"finaliser le montage|sonorisation du documentaire|payer les comediens|"
        r"post.production du documentaire|tournage des scenes|materiel de prise de vue)\b",
    ),
    "live_recorded_music": (
        r"\b(?:album|disque|ep|cd|vinyle|musical|chansons|trio de jazz|orchestre symphonique)\b",
        r"\b(?:enregistrement en studio|acces au studio d.enregistrement|location d.un studio|"
        r"mixage et masterisation|mixage et mastering|mastering de l.album|pressage des vinyles|"
        r"pressage vinyle|production de l.album|fabrication des cd|fabrication de cd|"
        r"enregistrer (?:mon|notre|le) (?:premier |nouveau )?disque)\b",
    ),
}
PAIRS = {name: (re.compile(title), re.compile(budget)) for name, (title, budget) in PAIRS.items()}

def evidence(paragraphs, funding, norm):
    decisions = []
    for label, (output, cost) in PAIRS.items():
        anchors = []
        for i, original in enumerate(paragraphs[:9]):
            if match := output.search(norm(original)):
                anchors.append((i, match.group()))
        if not anchors:
            continue
        for j, original in enumerate(funding[:12]):
            candidate = norm(original)
            if fee := cost.search(candidate):
                context = " ".join(norm(s) for s in funding[max(j - 2, 0): j + 1])
                if FUNDS.search(context) or re.search(r"\d[\d .,]* *(?:euros?|€|\$)", candidate):
                    decisions.append((label, anchors[0], (j, fee.group())))
                    break
    return decisions
