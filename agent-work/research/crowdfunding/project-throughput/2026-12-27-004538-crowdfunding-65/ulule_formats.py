"""Specific original offer types attested by literal title or pitch in short previews."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import unicodedata

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("input", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD",s.casefold()) if not unicodedata.combining(c))

definitions = {
    "Screen production or city film festival": r"court[ -]metrages?|long[ -]metrages?|film etudiant|film documentaire|court documentaire|film de fin d.etudes|film d.animation|documentary film|festival de cinema|festival du film|festival de courts|festival de court.metrics",
    "Recorded music with specific named release": r"premier album|premier ep|album studio|album jazz|album de [a-z]{3,}|album musical|musical album|debut album|disque vinyle|premier disque|premier single|enregistrement (?:d.e|de) (?:notre|mon) (?:album|ep|cd)|nouveau cd|nouvel album|premier cd|record our (?:ep|album)|album vinyle|enregistrement du cd|enregistrement de l.album|nuevo disco|nuevo album",
    "Photographic or fine art exhibition": r"exposition (?:de )?(?:photo\w*|peinture\w*|d.art contemporain)|expo (?:photo\w*|de photo\w*)|exposition artistique|photo(?:graphic|graphy) exhibition|residence d.artiste|residence artistique|galerie d.art|solo exhibition|exposition de sculpture",
    "Theater or physical performing arts": r"piece de theatre|compagnie de theatre|compagnie theatrale|festival (?:d.avignon|de theatre|de danse)|spectacle de (?:danse|cirque)|spectacle choregraphique|troupe de theatre|festival de marionnettes",
    "Defined physical food venue or product": r"epicerie (?:fine|solidaire|bio|vrac|sans emballage)|brasserie artisanale|micro.brasserie|cafe associatif|bar a [a-z]{4,}|food truck|camion (?:pizza|restaurant)|patisserie artisanale|boulangerie artisanale|restaurant (?:vegan|vegetalien|solidaire|gastronomique)|table d.hotes|livre de cuisine|livre de recettes|atelier de torr[ei]faction|huiles d.olive|sauces piquantes|confitures artisanales|glaces artisanales",
    "Apparel or named manufactured product": r"collection de (?:bijoux|vetements|manteaux|chaussures|chaussettes|lingerie)|boucles d.oreilles|ceintures en cuir|mallettes en cuir|vetements de sport|portefeuille en cuir|maillots de bain|carnet de lecture|lampe (?:de chevet|en bois)|lunettes de soleil",
    "Specific sport, animal care or humanitarian goal": r"club canin|abri pour chiens|refuge pour chats|refuge animalier|sanctuaire animalier|sterilisation de chats|mission humanitaire (?:au |en |aux |\()|forage (?:d.un puits|de puits)|stage infirmier|aide (?:aux sinistres|alimentaire d.urgence)|club de football|football club|equipe de football|club de rugby|stage (?:international )?d.aikido|raid 4l|4l trophy|tournoi de badminton|finale de natation|marathon des sables|championnat de france de|moulin a farine|ferme pedagogique",
    "Educational print edition with recognizable format": r"livre (?:de coloriage|de partitions|de comptines|musical pour|en braille)|album (?:photo|photographique) de|catalogue d.exposition|carnet de (?:voyage|recettes)|conte musical pour enfants|recueil de (?:poesies|poemes)|recueil poetique|premier roman romantique|edition d.un recueil de poemes",
}
rules = [(reason,re.compile(r"\b(?:"+rule+r")\b")) for reason,rule in definitions.items()]
scopes = re.compile(r"\b(?:jeu[x]?|game|role.play\w*|rpg\w*|jdr|donjon\w*|dungeon\w*|hexa?\w*|carte\w*|atlas|map\w*|sandbox|miniature\w*|figurine\w*|aventur\w*|interactif|interactive|fantastique|fantasy|ludiqu\w*|geek|gn|derives|puzzle|strateg\w*)\b")
repeats = re.compile(r"\b(?:(?:tome|vol(?:ume)?|episode|saison|chapitre|partie|acte|serie)\s+(?:[0-9]+|[ivx]+|deux|deuxieme|nouvelle)|(?:2e?|2eme|second[ea]?|deuxieme|troisieme|nouvelle|suite|prochain\w*)\s+(?:edition|serie|saison|album|lancement|campagne|tirage|tentative)|reassort|reedition|reimpression|reedition|relance\w*|retour|encore|reprint|relaunch|version [2-9]|reedition|deja finance\w*|^[12345] ?/ ?[12345]$|merci|thank you)\b")
counts=Counter()
with args.input.open() as source, args.output.open("w") as out:
    for line in source:
        row=json.loads(line)
        title, pitch = (fold(row[key]) for key in ("title","pitch"))
        text = title+" "+pitch
        if scopes.search(text) or repeats.search(text):
            continue
        if len(re.findall(r"[^\W_]+",title))<2 or title==pitch:
            continue
        for reason,rule in rules:
            match = rule.search(pitch) or rule.search(title)
            if not match:
                continue
            remainder = text.replace(match.group(),"")
            if len(re.findall(r"[a-z]{3,}",remainder))<2:
                continue
            row.update(status="excluded_explicit_non_target_offer",rule=reason,evidence_phrase=match.group())
            print(json.dumps(row,ensure_ascii=False),file=out)
            counts[reason]+=1
            break
print(json.dumps(counts,ensure_ascii=False,indent=2))
