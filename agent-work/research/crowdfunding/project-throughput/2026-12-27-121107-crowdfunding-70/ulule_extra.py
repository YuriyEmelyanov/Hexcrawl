"""Credit localized campaigns when the original preview states a narrow non-target format."""
from collections import Counter
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

sources, previous, out, audit=map(Path,sys.argv[1:])
used={r["native_id"] for r in map(json.loads,previous.open(encoding="utf-8"))}
exclude=re.compile(
    r"(?i)\b(?:hex\w*|point.?crawl|ttrpg|rpg\w*|jdr|jeu[x]? de r[oô]le|"
    r"rôlist\w*|rollensp\w*|dungeons?|donjons?|cartograph\w*|"
    r"campagne de jeu|jeu de campagne|atlas|meneurs?|monde ouvert|"
    r"pathfinder|shadowdark|déplacement régional|jouer des personnages|"
    r"plateau modulable|livre.jeu|miniatures?|"
    r"figurines?|escarmouch\w*|jeu de figurines|sandbox|"
    r"jouer un personnage|extensions pour|relanc\w*|réimprim\w*|"
    r"simulation de rôle|accessoires de jeu|jeu immersif)\b"
)
rules={
    "documented literature or illustration":r"roman graphique|roman d’aventure|roman d'aventure|roman de science.fiction|roman de science.fantasy|roman de fantasy|roman fantastique|conte fantastique illustré|romans de fantasy|manga(?: de [\w-]+)?|saga littéraire|roman autobiographique|livre autobiographique|autobiographie illustrée|livre d.art|tome .{0,6} illustré|récit (?:autobiographique|illustré|de voyage)|chronique (?:familiale|historique|littéraire)|encyclopédie (?:des jeux vidéo|sur final fantasy vii)|poésie illustrée|album photo|recueil (?:de photographies|illustré|d.illustrations|de poèmes)|(?:bd|bande dessinée) (?:d.aventure|policière|jeunesse|fantastique|historique)|bande dessinée à lire|série de bandes dessinées|intégrale des trois tomes|photo book",
    "screening or recording with named medium":r"web[ .-]?série amateur[e]?|série de comédie aventure|concert de jazz|enregistrer notre premier album|série de films d.animation|projet de film|film de fin d.études|moyen.métrage|première pièce de théâtre|premier documentaire|série documentaire|film documentaire sur|festival de jeux? vidéo|festival de jeux vidéos|film sur les|spectacle pour enfants|chorale de jeunes|projet artistique sur l.environnement sonore|chansons pour enfants|stand itinérant de découverte musicale|produire un court.métrage|enregistrement de mon premier album|enregistrement de notre premier album|compilation musicale",
    "closed-form tabletop game or educational activity":r"jeu de 7 familles|jeu des 7 familles|jeu de sept familles|jeu de cartes de sept familles|jeu de tarot|tarot divinatoire|oracle divinatoire|jeu divinatoire|jeu de 78 cartes|jeu de 54 cartes|jeu de 52 cartes|cartes de tarot|jeu de cartes pour aider les enfants|jeu de cartes à boire|jeu de cartes d.enquêtes et de déduction|jeu de société de bluff|course de chars antiques|concours de jeux vidéo|un festival de jeu vidéo|site de tournois de jeux vidéo|l.apprentissage des langues étrangères|apprendre l.alphabet|apprendre la conjugaison|chess club|jeu d.échecs|bar échiquéen|équipement de natation|compétition de natation",
    "specific community service, sporting activity or venue":r"micro.crèche bilingue|micro.crèche de|compétition internationale de natation|club de natation|expédition à vélo|en bateau de|course cycliste|bar gaming dans|camion.atelier répare|répare tous les pcs|livraison verte|bar spécialisé sur|ateliers de loisirs créatifs|magasin de jouets|aire de jeux adaptée|école de danse|tournoi de badminton|cours de yoga|crèche pour enfants|école maternelle|auberge de jeunesse|parc de trampolines|club de football|équipe de football|course à pied|championnat de france de|championnats du monde de|sport gaélique français|jeux olympiques de la jeunesse",
    "specific commercial manufactured goods or food":r"carte postale solidaire|affiches et cartes postales|cartes postales illustrées|carte de visite numérique|cartes de visite pour|ensemble de tasses|lot de chaussettes|chaussette dépareillée|chaussettes en laine|tee-shirt, short, débardeur|produits de seconde.main|mode de seconde.main|chocolat préféré|chocolat artisanal|production de chocolat|miel de nos ruches|pâtisseries artisanales|savon naturel|mode artisanale|tirage photographique signé|posters du littoral|reproduction d.art|jeu de société d.ambiance.{0,30}pâtisserie|défi de pâtisserie|développer l.application culinaire",
}
matchers={label:re.compile(r"\b(?:"+expr+r")\b",re.I) for label,expr in rules.items()}
rng=random.Random(277)
samples={}
tallies=Counter()
with sources.open(encoding="utf-8") as file,out.open("w",encoding="utf-8") as rows:
    for row in map(json.loads,file):
        if row["native_id"] in used:
            continue
        title=unicodedata.normalize("NFC",row["title"])
        pitch=unicodedata.normalize("NFC",row["pitch"])
        if exclude.search(f"{title} {pitch}") or len(pitch.split())<5:
            continue
        for label, expr in matchers.items():
            direct=expr.search(pitch)
            second=expr.search(title)
            if not direct and not (second and re.search(r"(?i)\b(?:cr[eé]\w*|realis\w*|"
                    r"illustr\w*|jou\w*|écr\w*|produ\w*|imprim\w*|"
                    r"publi\w*|ouvr\w*|financ\w*|fabriqu\w*|lanc\w*|acheter|"
                    r"expos\w*|propos\w*|tourn\w*|diffus\w*|voici|sortie|aid\w*|"
                    r"nouveau|nouvelle|annonc\w*|nous|précomman\w*|édite\w*)\b",pitch)):
                continue
            row.update(status="excluded_explicit_non_target_offer",rule=label,
                       product_witness=(direct or second).group())
            print(json.dumps(row,ensure_ascii=False),file=rows)
            tallies[label]+=1
            keep=samples.setdefault(label,[])
            if len(keep)<10:
                keep.append(row)
            elif (p:=rng.randrange(tallies[label]))<len(keep):
                keep[p]=row
            break
audit.write_text(json.dumps({"rules":tallies,"samples":samples},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
