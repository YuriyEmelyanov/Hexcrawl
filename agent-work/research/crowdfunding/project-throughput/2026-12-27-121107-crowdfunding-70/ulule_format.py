"""Credit clear non-target objects in unresolved source-exact Ulule previews."""
import json
from pathlib import Path
import random
import re
import sys
import unicodedata
from collections import Counter

source, dest, sample = map(Path,sys.argv[1:4])
risk = re.compile(
    r"(?i)\b(?:hex\w*|point.?crawl|rpg\w*|ttrpg\w*|jdr|"
    r"jeu[x]? de r[oô]le|rôliste\w*|rollenspiel|d&d|dnd|5e|d20|donjons?|"
    r"pathfinder|cartograph\w*|carte (?:régionale|de campagne)|"
    r"cahier de campagne|atlas|scénarios?|situations de jeu|sandbox|"
    r"figurines?|expansion|système de jeu|livre.jeu|moteur de règles|"
    r"lancer des dés|accessoires de jeu|relance|réédition|jeu hybride|"
    r"miniatures?|meneurs? de jeu)\b"
)
rules = {
    "fixed print, films, or recordings": (
        r"roman historique|roman policier|roman d.aventure|roman fantastique|romans pour la jeunesse|roman de science.fiction|manga|film documentaire|films d.animation|documentaire sur|documentaire explorant|documentaire consacré|court.métrage|long.métrage|comic|websérie|bande dessinée|bd historique|livre pour enfants|livre illustré pour enfants|album illustré|recueil de poèmes|recueil de poésie|poésie illustrée|livre de poésie|livre de cuisine|livre de recettes|livre témoignage|livre documentaire|fiction audio|album de musique|album de chansons|pièce de théâtre|spectacle de danse|film de fin d.études",
        r"\b(?:illustr\w*|littér\w*|histoire|roman|auteur\w*|écri\w*|"
        r"publi\w*|personnage\w*|tome|album|artiste|produc\w*|"
        r"financ\w*|sortie|réalise\w*|série|épisod\w*|"
        r"témoign\w*|compo\w*|enregistr\w*|musiciens?|théâtre|danse|"
        r"imprim\w*|récit|fiction|conte\w*|histori\w*|se lit)\b",
    ),
    "production of a precise retail or physical offer": (
        r"cartes postales|carte postale|carte de visite|tirages photo|"
        r"exposition photo|galerie photo|photographies originales|"
        r"jouets en bois|sacs en cuir|savons naturels|bijoux artisanaux|"
        r"bière artisanale|pain au levain|pâtisseries|brasserie artisanale|"
        r"cafés de spécialité|pâtisserie artisanale|colis de légumes|"
        r"décorations murales|tasses en céramique|vaisselle en céramique|"
        r"vente de plantes|fleurs séchées|tablettes de chocolat|miel local|"
        r"chaussures en cuir|sous.vêtements|sweats brodés|maroquinerie|"
        r"bougies parfumées|vêtements recyclés|petits créateurs|"
        r"vêtements pour enfants|affiches illustrées|illustrations murales",
        r"\b(?:imprim\w*|carte\w*|créat\w*|cré\w*|portrait\w*|"
        r"artiste\w*|expo\w*|financ\w*|ateli\w*|ache\w*|choisir|"
        r"outil\w*|textur\w*|brod\w*|fabriqu\w*|couleur\w*|"
        r"magasin|illustr\w*|solidaire|papier|enveloppe|édition|"
        r"légumes|ingrédients|récolt\w*|fleurs|cuisin\w*|ven\w*|"
        r"pain|artisan\w*|musée|impression|dessin\w*)\b",
    ),
    "specified non-roleplaying digital or social game": (
        r"jeu vidéo|jeux vidéo|jeu de société|jeu de plateau|jeu de cartes|jeu d.ambiance|jeux de société|jeu de 54 cartes|jeu de 52 cartes|jeu de tarot|jeux de cartes|jeu de 78 cartes|jeux d.évasion|escape room|jeu de piste",
        r"\b(?:console|consoles|steam|application mobile|pc|nintendo|xbox|"
        r"playstation|combat en temps réel|plateformeur|en ligne|"
        r"cardistry|jeu de 54 cartes|jeu de 52 cartes|tarot divinatoire|"
        r"pédagog\w*|conjugaison|compétitif|déduction|bluff|"
        r"jeu de piste à|énigmes à résoudre|dans les rues|"
        r"pour\s+(?:2|3|4|5)\s+joueurs|concurren\w*|"
        r"course de|roule les dés|tuile secrète|méthode d.apprentissage|"
        r"jouer au tarot|devenez le premier|cartes de tarot)\b",
    ),
    "local venue, production or sporting action": (
        r"micro.crèche|magasin de jouets|parc accrobranche|espace d.accueil|"
        r"compétition internationale de natation|sortie de chorale|salle de concert|"
        r"librairie solidaire|voyage à vélo|camion.atelier|"
        r"épicerie coopérative|magasin zéro déchet|café pour parents|"
        r"café poussette|salle d.escalade|club de natation|terrain de sport",
        r"\b(?:ouvertu\w*|ouvr\w*|créa\w*|achet\w*|voyag\w*|"
        r"lieu|organis\w*|concours|solidair\w*|rénov\w*|enfants|"
        r"quartier|accueil|tyroliennes|ateli\w*|répar\w*|déchets|"
        r"vélo|apprentissage|cyclis\w*|natation)\b",
    )
}
compiled = {kind: (re.compile(r"\b(?:"+exact+r")\b",re.I), re.compile(confirm,re.I)) for kind,(exact,confirm) in rules.items()}
counts = Counter()
samples = {}
rng = random.Random(20261227)
with source.open(encoding="utf-8") as file, dest.open("w",encoding="utf-8") as out:
    for row in map(json.loads,file):
        title=unicodedata.normalize("NFC",row["title"])
        pitch=unicodedata.normalize("NFC",row["pitch"])
        body=f"{title} {pitch}"
        if len(pitch.split())<4 or risk.search(body):
            continue
        for reason,(named,proof) in compiled.items():
            format_evidence=named.search(pitch) or named.search(title)
            confirmation=proof.search(pitch)
            if not format_evidence or not confirmation:
                continue
            if (format_evidence.string is pitch
                and format_evidence.start()<=confirmation.start()<format_evidence.end()):
                confirmation=proof.search(pitch,format_evidence.end())
                if not confirmation:
                    continue
            row.update(status="excluded_explicit_non_target_offer",rule=reason,
                       concrete_product=format_evidence.group(),
                       independently_described_operation=confirmation.group())
            counts[reason]+=1
            keep=samples.setdefault(reason,[])
            if len(keep)<9:
                keep.append(row)
            elif (pos:=rng.randrange(counts[reason]))<len(keep):
                keep[pos]=row
            print(json.dumps(row,ensure_ascii=False),file=out)
            break
sample.write_text(json.dumps({"rules":counts,"samples":samples},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
