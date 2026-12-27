"""Resolve archived Ulule pitches with a specific funded activity and supporting context."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

input_path, output_path, sample_path, *previous = map(Path, sys.argv[1:])
used = {row["native_id"] for path in previous for row in map(json.loads, path.open())}

def rx(s):
    return re.compile(r"\b(?:"+s+r")\b",re.I)

protected = rx(
    r"rpg\w*|ttrpg\w*|jdr|jeu[x]? de r[oô]le|rôlist\w*|rollenspiel|"
    r"jeux? de rôles?|dungeons?|donjons?|dnd|d&d|5e|d20|hex\w*|"
    r"cartograph\w*|univers (?:à explorer|modulable)|carte (?:du monde|régionale|de campagne)|"
    r"meneurs? de jeu|game masters?|shadowdark|pathfinder|mausritter|"
    r"livres?.jeux?|sorts et classes|écrans? de jeu|tirage de lieux|"
    r"campagne scénarisée|aventures? à jouer|scénarios? à jouer|"
    r"escape game de plateau|jeu de figurines|jeu d.aventure|"
    r"jouez un personnage|règles combinables|"
    r"lancer de dés|jeu en kit|escape game à la maison|"
    r"atlas|fiches? de personnages?|plateau modulable|"
    r"bac à sable|sandbox|générateurs?|figurines?|miniatures?|"
    r"livret de règles|bestiary|bestiaires?|extension de jeu|"
    r"relaunch|relance|réédition du jeu|autres jeux en cadeau"
)
patterns = {
    "physical escape venue or games retailer": (
        r"salle d[’']escape|escape (?:game|room)|bar (?:à |de )jeux|"
        r"bar ludique|café.jeux|taverne ludique|boutique de jeux|"
        r"boutique ludique|ludothèque|maison des jeux",
        r"nouvelle salle|(?:créer|création|créons|équip\w+) (?:d[’']une |une |la )?\w*(?:e|ème)?\s*salle|"
        r"salle immersive|expérience physique|ouverture|reprise|ouvr\w*|"
        r"local commercial|location des locaux|aménag\w*|en centre.ville|"
        r"mobilier|vitrine|comptoir|remplir les étagères|\d+ rue|"
        r"retrouvez.nous à|nouveau lieu|un lieu|un espace|vous accueill\w*|"
        r"café à|(?:escape game|escape room) (?:à|dans) [A-ZÀ-Ü][\w-]{2,}",
    ),
    "fixed publishing or audiovisual format": (
        r"bandes? dessinées?|\bbd\b|art.book|novella|roman(?: de |s? |$)|trilogie (?:de |fantasy|littéraire)|"
        r"manga|webcomics?|pièces? de théâtre|poèmes?|recueil|"
        r"saga (?:de |littéraire)|récit (?:de voyage|illustré)|livre photos?|"
        r"album (?:bd|de chansons|illustr\w+)|"
        r"film(?:s)?(?:\s+(?:fantastique|fiction|documentaire|d[’']animation))?|"
        r"web.série|série d[’']animation|court.métrage|long.métrage|"
        r"documentaire|tomes?\s*(?:[1-9]|[IVX]+)|revue littéraire",
        r"roman|tomes?|lecteu\w+|tirage|reliure|auteu\w*|écriv\w*|"
        r"pré.commande|précommand\w+|livres?|pages?|fantasy auto.édit\w*|"
        r"auto.édition|littéra\w+|exemplaires?|broché|volume|imprim\w*|"
        r"édit\w+|\bbd\b|illustr\w+|histoire de|conte|photograph\w*|"
        r"tourn\w+|épisodes?|production|filmer|réalis\w+|diffus\w+|"
        r"documentaire|finir le montage|films?|affiche de ciné\w*|projection|cinéma|"
        r"acteu\w+|festival|actrice\w*|reportage|série tv|série de court\w*",
    ),
    "non-tabletop sporting or social event": (
        r"jeux olympiques|jeux paralympiques|jeux mondiaux des sportifs|"
        r"tour (?:de france|de l[’']europe)|tournoi (?:d[’']escrime|de football|de rugby|de judo|de tennis)|"
        r"championnats?|course (?:à pied|solidaire|en bateau)|4l trophy|"
        r"marathon|rallye|tournoi de badminton|"
        r"équipe de basket|compétition sportive",
        r"championne?|olympiques?|olympiades?|\brio\b|"
        r"médaille|escrime sportive|arbitre|franchir|moteur|au volant|"
        r"\bvélo\b|cyclis\w+|km|coureur\w*|édition|septembre|"
        r"\b4l\b|défi sportif|don d[’']organe|entrain\w*|entraîn\w*|"
        r"prépar\w+|inscript\w*|nageur\w*|tennis|fédération|maillots?|"
        r"stade|du sport|joueurs? de football",
    ),
    "named digital game format": (
        r"jeux? vid[ée]o|video games?|jeu (?:mobile|sur mobile|par navigateur)|"
        r"gaming platform|point.and.click|jeu d[’']arcade",
        r"\bpc\b|steam|xbox|playstation|nintendo|\bios\b|android|"
        r"navigateur|cloud gaming|gameplay|console|"
        r"jeu vidéo pour|app store|télécharge\w*|plateformes? mobiles?|"
        r"plateformeur|en ligne|jeux? sur le web|webgame|manette|"
        r"jouable sur|version démo|game engine|jeu indépendant|jeu de gestion|"
        r"chef d[’']état et dirigez votre pays dans le jeu",
    ),
    "divination, ordinary cards, or instructional object": (
        r"cartes? d[’']oracles?|cartes? oracle\w*|"
        r"jeu de tarot|tarot divinatoire|oracle divinatoire|"
        r"cartes? de (?:yoga|bien.être|méditation)|"
        r"jeu de cartes de sept familles|jeu de 54 cartes|jeu de 52 cartes|"
        r"coffrets? de (?:couture|tricot|céramique)|"
        r"collection de coffrets? diy|jeux? pédagogiques?|cartes? pédagogiques?",
        r"divinat\w+|sérigraphi\w*|tarot|oracle\w*|"
        r"\d+ cartes|livret|tirage|arcanes?|prédiction|"
        r"méditation|bien.être|développement personnel|évolution personnelle|"
        r"initiation|non.dualité|étirements?|"
        r"postures?|chakra|apprendr\w+|couturi\w+|couture|costumes?|"
        r"enseigne\w+|formation|formateurs?|sécurité au travail|"
        r"conjug\w+|alphabet|outil (?:de révision|d[’']apprentissage)",
    ),
}

compiled = {kind:(rx(obj),rx(support)) for kind,(obj,support) in patterns.items()}
missed = Counter()
groups = defaultdict(list)

def classify(title,pitch):
    t=f"{title} {pitch}"
    if protected.search(t):
        return None
    for label,(obj,context) in compiled.items():
        first = obj.search(pitch)
        if first and (second := context.search(pitch[:first.start()]+" "+pitch[first.end():]+" "+title)):
            return label,first.group(),second.group()
        if (first := obj.search(title)) and (second := context.search(pitch)):
            return label,first.group(),second.group()
    return None

with output_path.open("w") as out:
    for row in map(json.loads,input_path.open()):
        if row["native_id"] in used:
            missed["credited_in_immediate_prior_batches"]+=1
            continue
        title=unicodedata.normalize("NFC",row["title"])
        pitch=unicodedata.normalize("NFC",row["pitch"])
        if len(pitch.split())<5 or not (verdict:=classify(title,pitch)):
            missed["insufficient_or_protected"]+=1
            continue
        label,offer,proof=verdict
        row.update(status="excluded_explicit_non_target_offer",rule=label,offer_witness=offer,detail_witness=proof)
        print(json.dumps(row,ensure_ascii=False),file=out)
        groups[label].append(row)
randomizer=random.Random(67)
sample_path.write_text(json.dumps({
    "skipped":dict(missed),
    "counts":{k:len(v) for k,v in groups.items()},
    "samples":{k:randomizer.sample(v,min(len(v),27)) for k,v in groups.items()}}, ensure_ascii=False,indent=2)+"\n")
