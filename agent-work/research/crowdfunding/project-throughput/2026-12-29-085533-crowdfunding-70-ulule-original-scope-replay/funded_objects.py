"""Specific original financial commitments, with campaign-scope corroboration."""

import re


def whole(expression):
    return re.compile(r"\b(?:" + expression + r")\b")


# Pairs of the stated project purpose and an expenditure for that object.
FAMILIES = {
    "funded_printed_publication": (
        r"livre[s]?|roman(?:s)?|bd|bande dessinee|recueil|ouvrage|album illustre|album jeunesse|tome|magazine|book|libro|libri|revista|boek|stripalbum",
        r"(?:imprimer|financer l.impression de|pour l.impression de|impression de|fabrication de|print(?:ing)? (?:of |a )?|imprimir|impresion de|stampa d[ei]|drukkosten van) (?:nos |des |mon |notre |ma |le |ce |la |du |cet |[0-9]+ )?(?:livres?|romans?|tomes?|ouvrages?|albums? (?:illustres?|bd)|bd|books?|libros?|boek|(?:premiers? )?exemplaires?)|impression et (?:l.)?expedition (?:du |des )|(?:tirage|impression) (?:initial\w* |de )?[0-9]{2,5} exemplaires",
    ),
    "funded_recording": (
        r"premier album|nouvel album|album musical|album de musique|cd|vinyle|disque|premier ep|chansons|enregistrement musical|physical release|new album|album release|disco",
        r"(?:pour financer|financer|budget pour|payer|financement de|couts? de|frais de) (?:le |la |des |du |l.)?(?:pressage|mixage|mastering|enregistrement)(?: d.u[nme]| d.e | de | du | de l.)|(?:enregistrer|mixer|produire|graver) (?:notre |nos |ce |ces |mon |un |le )?(?:premier album|nouvel album|premier ep|album|vinyle|cd|chansons|morceaux)|(?:pressage|duplication) (?:des |d.un |du |de |de l.)?(?:vinyles?|cd|disques?)(?: physique| en exemplaires)?",
    ),
    "funded_screen_production": (
        r"court[ -]?metrage|documentaire|long[ -]?metrage|clip (?:de|musical|officiel)|film|serie audiovisuelle|short film|feature film|cortometraggio|cortometraje",
        r"(?:budget|financement|couts?|frais|pour financer) (?:de |du |des |de la |le |la )?(?:tournage|post[ -]production|montage|sous.titrage)(?:\b)|(?:financer|assurer|aider a financer|pour) (?:le |la |les |notre )?(?:tournage|montage|post[ -]production) (?:de notre |de mon |du |de |d.un |d.une |de ce |de cette )?(?:film|clip|documentaire|court[ -]?metrage|serie)|(?:location|acheter|achat) (?:du |de |d.un |d.une )?(?:materiel de tournage|cameras?|micros? de tournage)",
    ),
    "funded_venue": (
        r"atelier|restaurant|librairie|cafe|boulangerie|epicerie|magasin|patisserie|boutique|galerie|cuisine|salon de the|ferme|local commercial|food truck|bar",
        r"(?:financer|payer|couvrir|participer a|achat de|frais de|pour l.) (?:les |l. |l.|la |de |des |un )?(?:travaux|renovation|amenagement|loyer|caution) (?:du |de la |de notre |du nouveau |de |d.un |d.une |de mon |de ma |de l.)?(?:local|atelier|commerce|salle|restaurant|boulangerie|librairie|cuisine|boutique|galerie)|(?:achat|acheter|financer) (?:d.un |d.une |une |de |un |le |du )?(?:machine a cafe|moulin a cafe|chambre froide|four de potier|four a pain|four professionnel|tour de potier|materiel de cuisine)",
    ),
    "funded_medical_or_animal_treatment": (
        r"chirurg\w*|hopital|maladie|handicap|veterinaire|refuge|animalier|prothese|fauteuil roulant|operation|soins",
        r"(?:financer|couvrir|rembourser|payer|recolter pour|aider a payer|prendre en charge) (?:les |le |l.|des |une |nos |mes |ses )?(?:frais (?:medicaux|veterinaires|d.hospitalisation)|honoraires (?:medicaux|veterinaires)|operation (?:chirurgicale|du genou)|traitements? (?:medicaux|veterinaires)|fauteuil roulant|prothese dentaire)|(?:prix|cout|achat) (?:d.un |d.une |de la |du |de )?(?:fauteuil roulant|prothese dentaire|materiel medical|medicaments|aide respiratoire)",
    ),
    "funded_sport_or_study_travel": (
        r"raid|championnats?|marathon|triathlon|competition|sporti\w*|stage|eleves|etudiants|4l trophy|europ.raid|etudes|formation|voilier|skipper",
        r"(?:financer|rembourser|payer|couvrir|prendre en charge|soutenir) (?:nos |mes |les |des |une |l.|le )?(?:billets? d.avion|frais (?:de transport|de deplacement|d.inscription|de voyage|d.hebergement|de scolarite|de formation))|(?:payer|financer) (?:l.inscription|le deplacement|l.hebergement) (?:au |aux |des |de l.|de mon |de notre )?(?:equipe|etudiants|eleves|raid|marathon|championnat|competition)",
    ),
    "funded_performance_or_exhibition": (
        r"festival|concert|exposition|spectacle|theatre|galerie|stand|salon|scene|biennale|circus|exposicion",
        r"(?:location|louer|financer|payer) (?:d.un |d.une |de |du |de la |la |une |le )?(?:salle de spectacle|salle de concert|theatre|scene|emplacement d.exposition|stand d.exposition)|(?:pour financer|financer|payer) (?:les |la |le |l.)?(?:cachets? des artistes|location de salle|remuneration des musiciens|accrochage des oeuvres|tirage des photos|transport des tableaux)",
    ),
}
PAIRS = {family: (whole(subject), whole(pledge)) for family, (subject, pledge) in FAMILIES.items()}
CONFIRM = whole(r"financ\w*|budget\w*|cout\w*|frais|collecte|euros|objectif|precommand\w*|vos dons|vos contributions")
WORD_GUARD = whole(r"livre.jeu|regles pour|regles de jeu|fiche de personnage|joueurs?|jeux? de roles?|hexcrawl|hexagones?|aide de jeu|scenario jouable|jeu dont vous etes|plateau de jeu|jeu de societe|jeu de figurines")


def evidence(headline, paragraphs, funding, rewards, normalize):
    head = normalize(headline)
    narrative = [normalize(row) for row in paragraphs[:26]]
    budgets = [normalize(row) for row in funding[:35]]
    offers = [normalize(row) for row in rewards[:28]]
    if WORD_GUARD.search(" ".join([head, *narrative, *budgets, *offers])):
        return None

    hits = []
    for family, (object_rule, pledge_rule) in PAIRS.items():
        anchor = object_rule.search(head)
        if anchor:
            matched_budget = next(((i,match.group()) for i,text in enumerate(budgets) if (match:=pledge_rule.search(text))),None)
            if matched_budget:
                num, phrase = matched_budget
                hits.append((family, 0, num, anchor.group(), phrase, None))
                continue

        matching_story = next(((i, phrase.group(), obj.group()) for i, text in enumerate(narrative,1)
                              if (phrase:=pledge_rule.search(text)) and (obj:=object_rule.search(text))
                              and CONFIRM.search(text)), None)
        if matching_story:
            num, phrase, named = matching_story
            hits.append((family, num, -1, named, phrase, None))
    return hits[0] if len(hits) == 1 else None
