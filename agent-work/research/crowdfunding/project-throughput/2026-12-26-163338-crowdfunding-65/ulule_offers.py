"""Find new adjudication candidates from explicit French campaign copy."""
import json
import re
import sys

offers = {
    "Financement d'un enregistrement audio": r"(?:(?:enregistrer|réaliser|produire|sortir|finaliser|financer|publier) (?:un|mon|notre|le|ce) (?:nouveau |premier |première |troisième |deuxième |prochain )?(?:album|ep|clip|cd|single)|(?:pressage|mixage|mastering) (?:de|du|d['’]un|de notre|de mon) (?:nouvel |premier )?(?:album|ep|vinyle|disque|cd))",
    "Financement d'un film": r"(?:(?:financer|terminer|réaliser|produire|finaliser) (?:le|la|un|une|mon|notre|ce|cette) (?:premier |prochain )?(?:court.métrage|long.métrage|film documentaire|documentaire)|(?:financer|soutenir|préparer) (?:le|la) (?:tournage|montage|production|post.production) (?:de|du|de mon|de notre|d['’]un) (?:notre |mon )?(?:film|documentaire|court.métrage))",
    "Ouverture d'un commerce alimentaire": r"(?:(?:ouvrir|lancer|installer|inaugurer|créer) (?:une?|mon|ma|notre|le|la) (?:premi(?:er|ère) |nouve(?:au|lle) )?(?:pâtisserie|restaurant|cantine|salon de thé|épicerie|boulangerie|fromagerie|food truck|café associatif))",
    "Édition d'un livre identifié": r"(?:(?:imprimer|éditer|autoéditer|publier|financer) (?:une?|mon|ma|notre|le|la|ce) (?:premier |nouveau )?(?:recueil de (?:poèmes|poésie|recettes)|livre jeunesse|livre de cuisine|livre pour enfants|livre de photographies|roman historique))",
    "Production d'un spectacle": r"(?:(?:jouer|présenter|financer|emmener|amener|monter|produire) (?:une?|mon|ma|notre|le|la|ce) (?:nouveau |premier |prochain )?(?:spectacle (?:de danse|de théâtre|de cirque|musical|vivant)|pièce de théâtre|comédie musicale))",
    "Travaux d'aménagement": r"(?:(?:construire|rénover|installer|équiper|ouvrir) (?:une?|mon|ma|notre|la|le|des|deux) (?:nouvelle? |nouveau )?(?:salles? de classe|école primaire|dispensaire|puits d['’]eau|panneaux solaires|centre de soins|salle de répétition|studio d['’]enregistrement|terrain de football))",
}
rules = [(reason, re.compile(r"\b" + pattern + r"\b", re.I)) for reason, pattern in offers.items()]
for line in sys.stdin:
    row = json.loads(line)
    match = next(((reason, hit.group()) for reason, rule in rules if (hit := rule.search(row["pitch"]))), None)
    if match:
        print(json.dumps({**row, "candidate_evidence": match[0], "matched_offer": match[1]}, ensure_ascii=False))
