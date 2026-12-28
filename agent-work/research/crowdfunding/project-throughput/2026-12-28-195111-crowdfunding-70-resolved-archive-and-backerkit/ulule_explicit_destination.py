"""Recognize original allocations to a specifically described, out-of-scope output."""
from pathlib import Path
import re
import sys

import ulule_production as base
from ulule_defined_formats import LANG_RISK


FAMILIES = (
    ("production_of_linear_audio",
     r"album (?:de |du |en )?(?:chansons|jazz|musique|vinyle)|(?:album|disque|ep) (?:solo|live|acoustique|musical)|"
     r"nouvel album|premier album|nouveau disque|enregistrer (?:nos|mes|ces) (?:chansons|morceaux)|\d+ chansons",
     r"studio d.enregistrement|mastering de l.album|mixage et (?:le )?mastering|frais d.enregistrement|"
     r"pressage (?:du cd|des cd|de \d+|de l.album)|enregistrement de l.album|presser les vinyles|payer le studio"),
    ("linear_paper_edition",
     r"roman (?:historique|policier|fantastique|jeunesse|d.amour)|roman graphique|bande dessinee|"
     r"histoires? pour enfants|recueil (?:de poemes|de nouvelles|de poesie)|manuscrit de \d+ pages|"
     r"illustrer (?:ce|mon|notre) livre|le livre retrace|recit autobiographique|livre de recettes",
     r"l.impression d(?:u|es) (?:livre|roman|ouvrages|recueils|albums|exemplaires)|frais d.impression|"
     r"tirage (?:initial|papier|imprime|de \d+)|frais d.edition|financer la relecture|payer l.imprimeur|"
     r"mise en page du livre|impression de \d+ exemplaires"),
    ("filmed_story",
     r"tournage (?:du film|d.un film|de notre film|du documentaire)|court.metrage|long.metrage|"
     r"une serie (?:documentaire|de videos)|serie de courts.metrages|realisateur du documentaire|"
     r"un documentaire (?:sur|de \d+ minutes)|un film (?:sur|de \d+ minutes)",
     r"frais de tournage|frais de post.production|materiel de tournage|cout du tournage|"
     r"paye[rz] les comediens|location d.une camera|cachets? des comediens|financer le montage|repas de l.equipe de tournage"),
    ("on_site_production",
     r"piece de theatre|representation theatrale|spectacle de (?:danse|cirque|theatre|clown)|"
     r"concert (?:de jazz|caritatif|acoustique|de lancement)|festival de (?:theatre|cinema|musique)|"
     r"exposition (?:de peintures|de photographies|photographique)",
     r"location de la salle|location de la scene|frais de (?:sonorisation|billetterie)|"
     r"cachets? (?:des artistes|des comediens|des musiciens)|cout des costumes|location de projecteurs|"
     r"encadrement des photos|tirage des photographies"),
    ("community_physical_facility",
     r"boulangerie|epicerie (?:de quartier|solidaire)|fromagerie|food.truck|patisserie|"
     r"cabinet de (?:kinesitherapie|massage)|creche (?:parentale|associative)|"
     r"centre equestre|ferme pedagogique|ecole maternelle|salle de sport|salle de danse",
     r"four (?:a pain|professionnel)|materiel de cuisine|achat d.un refrigerateur|travaux d.isolation|"
     r"travaux de plomberie|achat de (?:materiel scolaire|tables et chaises)|achat d.un camion|"
     r"equipement frigorifique|nouveaux vestiaires|renovation de la toiture"),
    ("specific_travel_or_physical_sport",
     r"championnat (?:de france|de belgique|d.europe|du monde)|rallye (?:automobile|raid)|tournoi (?:de foot|de rugby)|"
     r"voyage scolaire|sejour linguistique|transatlantique a la voile|competition de (?:danse|cyclisme)|marathon (?:de|des)",
     r"frais d.inscription|droits d.inscription|transport (?:de l.equipe|des eleves|des chevaux)|"
     r"frais de (?:sejour|transport|deplacement|logement)|billets? d.avion|frais d.hebergement"),
    ("physical_animal_care",
     r"refuge (?:pour animaux|animalier)|sauver (?:un chien|un chat|des chevaux)|"
     r"steriliser les chats|soins veterinaires|clinique veterinaire",
     r"factures? veterinaires?|frais veterinaires|payer (?:l.operation|les traitements)|"
     r"tarif de la sterilisation|achat de croquettes|cout de l.operation"),
)
RULES = tuple((name, base.word(output), base.word(cost)) for name, output, cost in FAMILIES)
ALLOCATION = base.word(
    r"a quoi servira|collecte|euros|budget|financ\w*|les fonds|frais|permettr\w*|"
    r"servira|cou[t]s?|aider|contribu\w*|achat|payer|montant|se repartit"
)
RISK = base.word(
    r"pack de jeux|festival du jeu|convention ludique|jeu en boite|jeu de strategie|"
    r"carte hexagonale|wargame|script interactif|fantasy game|ttrpg|jdr|"
    r"avec des des|le maitre du jeu|carnet de campagne|atlas de jeu"
)


def test(row):
    title, pitch = (base.clean(row.get(key)) for key in ("title", "pitch"))
    story = base.clean(row.get("campaign_description") or row.get("project_description"))
    uses = base.clean(row.get("campaign_uses") or row.get("project_uses"))
    if len(story) < 120 or len(uses) < 35:
        return None
    rewards = " ".join(base.clean(x.get("description")) for x in row.get("public_reward_descriptions") or [])
    full = " ".join((title, pitch, story, uses, rewards))
    if any(p.search(full) for p in (base.RED_FLAGS, base.RISK, LANG_RISK, RISK)):
        return False
    if not ALLOCATION.search(uses):
        return None
    proof = []
    objective = " ".join((title, pitch, story[:1700]))
    for label, output, expense in RULES:
        purpose = output.search(objective)
        cost = expense.search(uses)
        if purpose and cost:
            location = uses[max(0, cost.start()-24):cost.end()+73]
            proof.append((label, purpose.group(), "creator describes the output and identifies a matching expense in the original funding-use field", cost.group(), location))
    return proof[0] if len(proof) == 1 else None


if __name__ == "__main__":
    base.test = test
    base.main(*map(Path, sys.argv[1:]))
