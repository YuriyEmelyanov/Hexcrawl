"""Recognize campaigns whose original title and rewards name one concrete medium."""

import re
from collections import defaultdict


def rx(s):
    return re.compile(r"\b(?:" + s + r")\b")


PUBLICATION_HEAD = rx(
    r"livre[s]?|livret[s]?|roman(?:s|esque)?|manga(?:s)?|bande[ -]dessinee|bd|tome(?:s)?|"
    r"romance (?:contemporaine|gothique|paranormale|historique|young adult|dramatique|one.shot)|"
    r"romantasy|edition (?:reliee|integra[lr]\w*|brochee|numerique|collector)|re[ -]?edition|"
    r"broche|reliee|recueil|parution|BD imprimee|edition hardback|comic book|graphic novel"
)
PUBLICATION_OBJECT = rx(
    r"(?:mon|ma|ton|ta|notre|le|la|un|une|deux|trois|[1-9][0-9]?)\s+(?:petit |grand |premier |nouveau )?"
    r"(?:livres?|livrets?|romans?|mangas?|bandes? dessinees?|bd|tomes?|recueils?|ebooks?)|"
    r"(?:livres?|livrets?|romans?|mangas?|bd|tomes?|recueils?)\s+(?:dedicaces?|signes?|broches?|relies?|"
    r"papier|physiques?|numeriques?|simples?|seuls?|au choix|avec|versions?|imprime[se]s?|classiques?)|"
    r"pack (?:livres?|romans?|mangas?|bd|tomes?|recueils?)|edition (?:brochee|reliee|numerique|hardback)"
)
READING_MATERIAL = rx(
    r"premier chapitre|premieres pages|auto.edition|maison d.edition|maquette d.impression|"
    r"bibliotheque de romans|texte integral|extraits? (?:du |de |de la )?(?:roman|livre|bd)|"
    r"publication de (?:ce|mon|notre|ma|la|le) (?:tome|roman|livre|manga)|"
    r"roman (?:broche|relie|papier)|édition (?:brochee|reliee)|"
    r"impression (?:du|des|de notre|de ce|de mon) (?:tome|livre|manga|roman|bd)"
)
EDITORIAL_DISTRIBUTION = rx(
    r"edition (?:collector|reliee|brochee|integrale)|broche et collector|hardback|"
    r"imprimer le livret|sortie en librairie|editions? (?:collector|numeriques?)|"
    r"(?:couverture|finitions) (?:cartonnee|rigide|luxueuses)|jaspage"
)
BOOK_AMBIGUITY = rx(
    r"regles du|livre de regles|regles pour|systeme de|bestiaire|deckbuilder|kit scenario|"
    r"livre.jeu|livre dont vous etes|plusieurs fins selon|choisis ton chemin|"
    r"rewards? (?:of |pour )?miniatures|lancement simultane|personnages pre.tires|fiche de personnage"
)
MEDIA = {
    "fixed_screen_production": (
        rx(r"court[ -]?metrage|long[ -]?metrage|documentaire|film d.animation|film (?:documentaire|de fiction|independant)|serie (?:web|animee|documentaire)"),
        rx(r"avant[ -]?premiere (?:du film|de notre|de la serie)|projection (?:du film|privee)|"
           r"lien (?:de |pour )?visionnage|generique de (?:fin|notre film)|billet\w* (?:pour |a )la projection"),
    ),
    "fixed_music_release": (
        rx(r"album(?:s)?|vinyle(?:s)?|nouvel ep|premier ep|disque(?:s)?|"
           r"album inclut|enregistrement de (?:mes|nos) chansons"),
        rx(r"l.album|un album|le cd|le vinyle|un vinyle|"
           r"(?:album|cd|vinyle) (?:dedicace|numerique|signe|physique|a telecharger)|streaming de (?:l.album|notre album)"),
    ),
    "physical_exhibition": (
        rx(r"exposition (?:de |des |d.art|photo|photographique|itinerante)|festival (?:d.avignon|de cinema|de theatre|de musique)"),
        rx(r"entree (?:a |pour )l.exposition|vernissage|"
           r"billet pour (?:le festival|le vernissage)|pass (?:pour |festival)|un tirage photo|tirage photographique"),
    ),
    "physical_hospitality": (
        rx(r"restaurant|food[ -]truck|cafe|patisserie|fromagerie|boulangerie|epicerie|salon de the|gite|maison d.hotes"),
        rx(r"(?:dejeuner|diner|repas|petit.dejeuner) (?:pour|chez|au |gastronomique)|"
           r"menu (?:degustation|pour|du chef)|nuit (?:dans|pour |au |en gite)|journee au gite|"
           r"meals for two|bon repas|burger .*boisson"),
    )
}


def label(value):
    if isinstance(value, dict):
        return value.get("fr") or value.get("en") or next((x for x in value.values() if x), "")
    return str(value or "")


def evidence(headline, about, funding, rewards, normalize):
    head=normalize(headline)
    narrative=[normalize(s) for s in about[:16]]
    expenses=[normalize(s) for s in funding[:16]]
    reward_lines=[normalize(label(r)) for r in rewards[:28]]
    found=defaultdict(list)
    if (declared:=PUBLICATION_HEAD.search(head)) and not BOOK_AMBIGUITY.search(" ".join([head]+narrative+expenses)):
        books=[(i,x.group()) for i,text in enumerate(reward_lines,1) if (x:=PUBLICATION_OBJECT.search(text))]
        story=next(((i,t.group()) for i,text in enumerate(narrative,1) if (t:=READING_MATERIAL.search(text))),None)
        cost=next(((i,t.group()) for i,text in enumerate(expenses) if (t:=READING_MATERIAL.search(text))),None)
        if books or story or cost:
            j,sig=story or (0,declared.group())
            b, payment=cost or (-1,"")
            reward_number, offer=books[0] if books else (None,None)
            found["identified_fixed_book"].append((j,b,sig,offer or payment or declared.group(),reward_number))
        elif (physical:=EDITORIAL_DISTRIBUTION.search(head)) and rx(r"roman\w*|romance|romantasy|manga|bande[ -]dessinee|\bbd\b").search(head):
            found["identified_fixed_book"].append((0,-1,declared.group(),physical.group(),None))
    for family,(head_rule,reward_rule) in MEDIA.items():
        anchor=head_rule.search(head)
        if not anchor:
            continue
        hits=[(i,x.group()) for i,r in enumerate(reward_lines,1) if (x:=reward_rule.search(r))]
        if hits:
            position,text=hits[0]
            found[family].append((0,-1,anchor.group(),text,position))
    if len(found)==1:
        family, [points]=next(iter(found.items()))
        return family,*points
    return None
