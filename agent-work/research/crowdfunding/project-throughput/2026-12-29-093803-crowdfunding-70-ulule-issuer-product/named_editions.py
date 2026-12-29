"""Recognize original, identified literary editions and recorded music media."""
import re
from closed_offer import words
from issuer_products import TABLE

ORDINAL_NUMBERS = {
    "i":1,"ii":2,"iii":3,"iv":4,"v":5,"vi":6,"vii":7,"viii":8,"ix":9,"x":10,
    "xi":11,"xii":12,"xiii":13,"xiv":14,"xv":15,"xvi":16,
}
VOLUME = re.compile(r"\b(?:tome|volume|vol\.|chapitre|numero|t)\s*(?:n[o°]\s*)?([0-9]{1,2}|[ivx]{1,5})(?!\w)",re.I)
LITERARY = words(r"light novels?|manga\w*|webtoons?|bande[s]? dessinee[s]?|roman(?:s)?(?: jeunesse| historique| graphique| de fantasy| sf| feel.good)?|recueil (?:de poesie|de nouvelles|de contes)|livre (?:de contes|jeunesse|illustre|pour (?:enfants|les [0-9]))|shojo|shonen|roman graphique|exemplaires? (?:papier|broche\w*)")
EDITION = words(r"broche\w*|relie\w*|impression|imprime\w*|edition|exemplaires?|livre[s]?|\bbd\b|cartonne\w*|dedicac\w*|format papier|version papier|[0-9]+\s*pages|epub|chapitres?")
MUSIC = words(r"groupe de (?:rock|metal|jazz|musique)|mon (?:premier|deuxieme|nouvel) album|notre (?:premier|deuxieme|nouvel) album|enregistrement|groupe|rock alternatif|musicien\w*|concert|tenor|repertoire|\bep\b|\blp\b|mixage|pressage")
MEDIA = words(r"\b(?:cd|vinyle) (?:et|\+|de|du|avec|signe\w*|dedicac\w*)|(?:sur|format|en) (?:double cd|cd|vinyle)|(?:album|disque) physique|album dedicace\w*|(?:original|nouveau) (?:cd|vinyle)|[0-9]+\s*(?:cd|vinyles?)")
DOUBT = words(r"jeu[x]?|game|ludique|figurines?|livre de regles|manuel du meneur|prolongations?|deuxieme chance|retardataires|seconde impression|reimpression|reedition|financement prolonge|suite du financement|prolonger la campagne|late pledge|reboot|age de garder|suppl[ée]ments de jeu|dice|trading card|escape game")

def numbers(text):
    return {int(t) if t.isdecimal() else ORDINAL_NUMBERS[t] for m in VOLUME.finditer(text)
            if (t:=m.group(1).lower()).isdecimal() or t in ORDINAL_NUMBERS}

def evidence(entry, norm):
    lead=[entry["title"]+" "+entry["pitch"], *entry["fields"]["description"]["paragraphs"],
          *entry["fields"]["description_funding"]["paragraphs"]]
    author=[norm(t) for t in lead]
    title=norm(entry["title"])
    paragraphs=[(r["position"],r["id"],k,p,norm(p),r["titles"])
                for r in entry["reward_details"] if r["id"] is not None
                for k,p in enumerate(r["paragraphs"],1) if p]
    combined=" ".join([*author,*(p[4] for p in paragraphs)])
    if TABLE.search(combined) or DOUBT.search(combined):
        return None
    ids=numbers(title)
    exact_volume=next(iter(ids)) if len(ids)==1 else None
    detected=[]
    if exact_volume is not None:
        mark=next(((i,m) for i,x in enumerate(author) if (m:=LITERARY.search(x))),None)
        if mark is not None:
            for pos,ident,k,original,p,labels in paragraphs:
                if exact_volume in numbers(p) and (m:=EDITION.search(p)):
                    detected.append(("authored_numbered_literary_edition",mark,
                                     [(pos,ident,k,original,m.group(),None,labels)]))
                    break
    elif (anchor:=MUSIC.search(author[0])):
        witness={}
        for pos,ident,k,original,p,labels in paragraphs:
            if (m:=MEDIA.search(p)) and ident not in witness:
                witness[ident]=(pos,ident,k,original,m.group(),None,labels)
        if len(witness)>=2:
            detected.append(("authored_recorded_music_media",(0,anchor),list(witness.values())))
    return detected[0] if len(detected)==1 else None
