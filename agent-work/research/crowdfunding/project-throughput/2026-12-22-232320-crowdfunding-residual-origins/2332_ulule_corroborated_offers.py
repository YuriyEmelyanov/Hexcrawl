"""Reconcile saved Ulule native observations and screen documented funding offers."""
from collections import Counter
import json
from pathlib import Path
import re
from importlib import import_module

previous = import_module("2308_ulule_concrete_media")
previous.RULES = [
    ("explicit_recording_or_release",
     re.compile(r"\b(?:premier|nouvel|nouveau|première|deuxième|second|deuxi[eè]me|troisième)\s+(?:ep\b|album\b|disque\b|vinyle\b)|\b(?:sortie|enregistrement|pressage|disque|album|financer|financement|précommande|produire|production|publication|réédition)\s+(?:de |d[’']|du |des |mon |notre |ce |un |une |de mon |de notre |de leur |de ce |d'un |d’une |d'une )+(?:album|ep\b|cd\b|vinyle|disque)\b",re.I),
     re.compile(r"\b(?:titres|musical\w*|chanson\w*|rock|jazz|folk|choral\w*|orchestre|orchestre|musicien\w*|rap|studio|chant|musique|acoustique|composition\w*|artiste|duo|trio|concert|voix|release|record|tracks|mix|mastering|guitar\w*|pian\w*|violon\w*|pressage|tournée|vinyl\w*|groupe|album|disque|enregistr\w*|\d+\s*(?:ème|e)\s*album)\b",re.I),set()),
    ("specific_published_noninteractive_work",
     re.compile(r"\b(?:mon|notre|premier|nouveau|première|nouvelle|publier (?:mon|notre|un|une)|publication (?:de|d[’']un)|édition (?:de|d[’']un)|soutenir (?:mon|notre))\s+(?:premier |première |nouveau |nouvelle )?(?:roman|bd\b|comics|manga|recueil de nouvelles|recueil de contes|biographie|autobiographie|bande dessinée|livre de poésie)\b",re.I),
     re.compile(r"\b(?:illustr\w*|lectur\w*|essai\w*|romanc\w*|personnages?|années|passion|[ée]crit\w*|[ée]criture|amour|humour|dessins?|dessinateur\w*|encre|chapitre\w*|publi\w*|pages?|tirage|exemplaires?|aventures? de|litt[eé]raire|[ée]dit\w*|racont\w*|témoignage\w*|po[ée]sie|publications?|planches?|noir et blanc|coloris\w*|impression|tome|volume|imprim\w*|lecteur\w*)\b",re.I),set()),
    ("film_or_series_production",
     re.compile(r"\b(?:mon|notre|premier|nouveau|première|nouvelle|un|une|tournage (?:du|de notre|de mon|d[’']un)|production (?:du|de notre|de mon|d[’']un))\s+(?:court[ -]m[ée]trage|long[ -]m[ée]trage|documentaire|web[ -]?s[ée]rie|film de fiction|film documentaire)\b",re.I),
     re.compile(r"\b(?:tournage|circuits? de diffusion|postproduction|post-production|réalis\w*|projections?|décors?|costumes?|film\w*|cin[eé]ma|p[eé]licule|montage|distribution|diffusion|images?|com[eé]dien\w*|act[ericu]+\w*|mat[ée]riel|acteur\w*|festivals?|cam[ée]ra\w*|documentaire|sonorisation|captation|[ée]quipe technique|sc[eé]nario|premier r[oô]le|s[eé]rie|[ée]pisode\w*|vid[ée]os?|m[ée]trage)\b",re.I),set()),
    ("physical_operating_place_with_identified_purpose",
     re.compile(r"\b(?:cr[eé]ation|ouverture|reprise|installation|am[ée]nagement|r[eé]novation|construction|[ée]quipement|d[ée]m[ée]nagement|agrandissement|restauration|ouvr(?:e|ir|ons)|am[ée]nag(?:er|eons))\s+(?:d[’']|de |du |des |les |le |la |mon |ma |mes |notre |nos |un |une |l[’'])+(?:cabinet v[ée]t[ée]rinaire|four [àa] pain|bergerie|microbrasserie|boulangerie\b|p[âa]tisserie\b|fromagerie\b|cuisine professionnelle|atelier c[ée]ramique|moulin [àa] huile|[ée]picerie\b|verger\b|poulailler\b|refuge animalier|salon de coiffure|salle de danse|studio d.enregistrement|salle de sport|brasserie\b|ferme\b|serre\b|restaurant\b|cuisine\b)\b",re.I),
     re.compile(r"\b(?:farine\w*|achat|travaux|isol\w*|travaux|pain|bio|chèvres?|moutons?|poules?|volailles?|chèvrerie|chevaux?|producteurs?|[ée]levage|apicole|agricol\w*|agriculture|nourriture|circuit court|maraîch\w*|l[ée]gumes?|plants?|vaches?|potager|bières?|brasseur\w*|brassin\w*|houblon\w*|fermentation|four|cuisin\w*|nourrir|soins?|viande|animaux?|chiens?|chats?|produits? locaux|plat[s]? |cuisine |pains?|cuisinier\w*|savoir.faire|m[ée]tier|équipe|client\w*|v[ée]g[eé]tal\w*|terra\w*|agro\w*|autonomi\w*|implantation|conserverie|machines?)\b",re.I),set()),
]
# The stable runner writes its usual output; redirect only its output filename.
class RunFolder:
    def __init__(self,path):
        self.path=path
        self.parent=path.parent
    def __truediv__(self,path):
        if path=="r4-ulule-cultural-candidates.json":
            return self.path/"r5-ulule-raw-candidates.json"
        return self.path/path
    def glob(self,pattern):
        return self.path.glob(pattern)

previous.here=RunFolder(Path(__file__).parent)
previous.scan()
rows=json.loads((previous.here/"r4-ulule-cultural-candidates.json").read_text())
print(Counter(r["rule_id"] for r in rows))
