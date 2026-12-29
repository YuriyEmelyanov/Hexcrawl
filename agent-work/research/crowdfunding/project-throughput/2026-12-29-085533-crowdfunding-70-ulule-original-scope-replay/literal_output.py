"""Recognize complete project-purpose clauses that name a concrete deliverable."""

import re

INTENT = (
    r"(?:cette|la|notre|ma)\s+(?:campagne|collecte)\s+(?:vise\s+(?:a|le|la)|a\s+pour\s+but\s+(?:de|d.)|"
    r"permettra\s+(?:de|d.)|servira\s+(?:a|au|aux))\s*|"
    r"(?:votre|ton|vos)\s+(?:soutien|aide|participation|dons?)\s+(?:va\s+(?:permettre\s+(?:de|d.)|servir\s+a)|"
    r"(?:me\s+|nous\s+)?permettra\s+(?:de|d.))\s*|"
    r"(?:les\s+fonds|le\s+financement|l.argent\s+collecte)\s+(?:serviront?\s+(?:a|au|aux)|"
    r"permettr\w*\s+(?:de|d.))\s*|"
    r"(?:nous\s+(?:avons\s+besoin\s+de\s+vous\s+pour|souhaitons|voulons)|je\s+(?:souhaite|veux))\s*|"
    r"(?:aidez(?:[ -]nous|[ -]moi)?\s+a|participez\s+a|aide(?:z)?\s+a|"
    r"soutenez\s+la|contribuez\s+a|financons\s+ensemble|soutenir\s+la)\s*"
)
DETERMINER=r"(?:(?:des|les|ses|nos|mes|leurs|mon|ma|notre|du|un|une|le|la|de|ce|cette|l.|d.)\s*){0,3}"
OUTPUTS={
    "printing_a_specific_book": (
        r"imprimer|reimprimer|publier|auto.editer|faire\s+imprimer|financer\s+l.impression\s+(?:de|du|d.)|"
        r"edition\s+(?:de|du|d.)|impression\s+(?:de|du|d.)|pour\s+l.impression\s+(?:de|du|d.)",
        r"roman(?:s)?|livret(?:s)?|recueil\s+(?:de\s+(?:poemes|poesie|nouvelles|photos|recettes))|"
        r"manga(?:s)?|bande[ -]dessinee|ouvrage\s+(?:illustre|historique|photographique|educatif)|"
        r"livre\s+(?:de\s+(?:recettes|cuisine|photos|photographies|contes)|jeunesse|illustre|photographique|d.art)|"
        r"tome\s+(?:[1-9]|final|trois|deux)\b",
    ),
    "producing_a_film": (
        r"financer(?:\s+(?:la\s+production|le\s+montage|la\s+postproduction)\s+(?:de|du|d.))?|"
        r"produire|tourner|realiser|monter|achever|tournage\s+(?:de|du|d.)|production\s+(?:de|du|d.)",
        r"court[ -]?metrages?|long[ -]?metrages?|films?\s+(?:documentaires?|d.animation|de\s+fiction|independant)|"
        r"documentaire\s+(?:sur|de|avec|qui)\s+[a-z]{3,}|serie\s+(?:documentaire|d.animation)|clips?\s+video",
    ),
    "recording_a_specified_release": (
        r"enregistrer|sortir|presser|mixer|produire|publier|financer\s+(?:la\s+sortie|l.enregistrement|le\s+pressage)\s+(?:de|du|d.)|"
        r"sortie\s+(?:de|du|d.)|production\s+(?:de|du|d.)|enregistrement\s+(?:de|du|d.)",
        r"album\s+(?:de\s+(?:rock|jazz|chansons|pop|musique|metal)|musical|[1-9][0-9]?\s+titres)|"
        r"(?:premier|nouveau|nouvel|deuxieme|dernier)\s+(?:album|ep|cd|vinyle)|disque\s+de\s+chansons|disque\s+vinyle",
    ),
    "holding_a_real_arts_event": (
        r"organiser|preparer|mettre\s+en\s+place|monter|tenir|financer|programmer|organisation\s+(?:de|du|d.)",
        r"festival\s+(?:de\s+(?:danse|theatre|musique|cinema)|d.avignon)|"
        r"exposition\s+(?:de\s+(?:photos|photographies|peinture|sculptures|dessins)|photo\w*|d.art)|"
        r"concert\s+(?:de\s+|caritatif|benefique)|spectacle\s+(?:de\s+(?:danse|theatre)|musical)",
    ),
    "operating_a_physical_venue": (
        r"ouvrir|amenager|reparer|renover|reouvrir|construire|creer|equiper|"
        r"ouverture\s+(?:d.|de|du)|amenagement\s+(?:d.|de|du)|renovation\s+(?:d.|de|du)",
        r"micro[ -]?creche|epicerie\s+(?:bio|solidaire|participative|sans\s+emballage|vrac)|"
        r"restaurant(?:\s+(?:vegetarien|bar|solidaire|associatif))?|boulangerie\s+(?:artisanale|bio|au\s+levain)|"
        r"patisserie|salon\s+de\s+the|coffee\s+shop|cafe\s+(?:associatif|culturel|solidaire)|fromagerie|"
        r"atelier\s+(?:de\s+(?:poterie|ceramique|couture|reparation\s+de\s+velos)|d.artisan)|"
        r"refuge\s+(?:animalier|pour\s+(?:chiens|chats|animaux))|centre\s+equestre|"
        r"gite\s+\w+|maison\s+d.hotes|garage\s+solidaire",
    ),
    "building_real_infrastructure": (
        r"acheter|acquerir|installer|reparer|construire|renover|mettre\s+aux\s+normes|"
        r"financer\s+(?:l.achat|la\s+construction|l.installation)\s+(?:de|d.)",
        r"puits\s+(?:d.eau|dans|pour)|systeme\s+d.irrigation|prothese\s+(?:dentaire|de\s+jambe|auditive)|"
        r"fauteuil\s+roulant|lits?\s+d.hopital|defibrillateurs?|banque\s+alimentaire|"
        r"panneaux?\s+solaires?|borne\s+de\s+recharge\s+electrique|abri\s+pour\s+(?:animaux|chiens|chats)|"
        r"local\s+(?:pour\s+|associatif)|station\s+de\s+reparation\s+pour\s+velos|"
        r"materiel\s+(?:medical|scolaire|de\s+soins|de\s+cuisine)|maraude\s+alimentaire",
    ),
    "tangible_agricultural_output": (
        r"lancer|planter|cultiver|installer|financer|equip\w*|amenager|"
        r"plantation\s+(?:d.|de|du)|financer\s+(?:la\s+plantation|les\s+amenagements)\s+(?:de|du|des)",
        r"verger(?:\s+\w+)?|rucher|ferme\s+(?:maraichere|agroecologique|biologique)|"
        r"potager\s+(?:partage|collectif|solidaire|pedagogique)|arbres?\s+fruitiers?|jardin\s+maraicher|ruches",
    ),
    "defined_sport_or_learning_trip": (
        r"participer\s+(?:a|au|aux)|faire\s+participer|financer|organiser|"
        r"prendre\s+part\s+(?:au|aux|a)",
        r"(?:4l[ -]?trophy|triathlon\s+(?:de|d.)|championnat\s+(?:d.europe|de\s+france|du\s+monde)\s+(?:de|d.)|"
        r"marathon\s+(?:de|du|d.)|expedition\s+(?:scientifique|polaire|arctique)|"
        r"voyage\s+(?:humanitaire|scolaire|d.etudes)|stage\s+(?:humanitaire|d.etudes))",
    ),
    "defined_physical_merchandise": (
        r"produire|fabriquer|debuter\s+la\s+fabrication\s+(?:de|du|des)|"
        r"financer\s+(?:la\s+fabrication|la\s+production)\s+(?:de|du|des)|lancer\s+(?:la\s+production\s+(?:de|du|des))?",
        r"(?:premiere\s+serie\s+(?:de|du|des)\s+)?(?:tee[ -]?shirts?|t[ -]?shirts?|"
        r"sacs\s+(?:a\s+dos|en\s+cuir)|flacons?\s+de\s+parfum|savons?\s+(?:artisana\w*|naturels?)|"
        r"chaussures?\s+(?:en\s+cuir|de\s+sport)|vetements?\s+(?:en\s+coton|en\s+lin|pour\s+enfants)|"
        r"collection\s+(?:de|d.)\s*(?:vetements|parfums|bijoux|chaussures))",
    ),
}
PATTERNS = {
    label: re.compile(r"\b(?:" + INTENT + r")\s*(?:" + operation + r")\s+" + DETERMINER + r"(?:" + obj + r")\b")
    for label,(operation,obj) in OUTPUTS.items()
}


def purpose(title, pitch, description, budget, normalize):
    # A self-contained, affirmative clause in one author field is enough.
    fields=[("pitch",0,pitch)]+[("story",j,p) for j,p in enumerate(description[:24],1)]
    fields+=[("budget",j,p) for j,p in enumerate(budget[:28])]
    matches={}
    for field,index,raw in fields:
        text=normalize(raw)
        for label,pat in PATTERNS.items():
            hit=pat.search(text)
            if hit is None:
                continue
            # Keep conditional stretch goals and references to other projects out.
            adjacent=text[max(0,hit.start()-90):hit.end()+65]
            if re.search(r"\b(?:si on depasse|si nous atteignons|precedente collecte|ancienne campagne|autre campagne|ancienne edition|ancien projet|l.annee derniere|deja finance|nouvelle tentative)\b",adjacent):
                continue
            matches.setdefault(label,(field,index,hit.group()))
    if len(matches)==1:
        label,(field,idx,clause)=next(iter(matches.items()))
        return label,idx if field=="story" else 0,idx if field=="budget" else -1,clause,clause,None
    return None
