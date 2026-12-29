"""Propose author-linked project dispositions for manual assessment."""
from pathlib import Path
import collections
import json
import re
import sys
import unicodedata

def normalized(s):
    return " ".join("".join(c for c in unicodedata.normalize("NFKD",s.lower().replace("’","'"))
                            if not unicodedata.combining(c)).split())

ROOT = Path(__file__).parent
families = {
    "editorial": r"manga|manhua|illustrations?|bestiaire|album|vol(?:ume)?|recueil|roman|tome|bandes? dessin[eé]es?|fiction|fanzine|livre|anthologie|artbook|broche|reli[eé]",
    "service": r"festival|spectacle|concert|theatre|scenique|competition|exposition|vernissage|tournee|tournoi|marathon|concerts?|evenement|restaurant|caf[eé]|boulangerie|epicerie|savonnerie|brasserie|food.truck|terrasse|salon|librairie|patisserie|traiteur|creperie",
    "civic": r"refuge|secours|solidar\w+|association|orphelinat|reconstrui\w+|sanctuaire|victimes|maladie|orphelins|poulailler|exploitation agricole|club sportif",
    "commercial": r"appli(?:cation)?|logiciel|app|plateforme|service en ligne|site web|site internet|saas|chaussures?|talons?|veste|pantalon|savate|miel|soie|sac|hoodie|t.shirt|chaussettes?|lingerie|pull|bougie|boisson|biere|coton|robe|savons?|huile|infusion|maquillage|soin|baskets?|vetements?|casque|charentaises?|chocolats?",
    "screen_audio": r"podcast|vinyle|album musical|webserie|film|musique|clip|documentaire|court metrage|tournage|chanson|disque|cd",
    "tabletop": r"cartes|plateau|echecs|escape|jeux? de societe|joueur|quiz|edutainment|cooperatif|pions|puzzle|escape box|enquetes|mecanique|defis|meeple|board games?",
}
family = re.compile(r"\b(?:"+families[sys.argv[1]]+r")\b")
keep = re.compile(r"\b(?:jeu[x]? de ro[lô]e|meneurs? de jeu|jdr|ttrpg|rpg|gamebook|livres? jeu[x]?|rollenspiel|"
                  r"juego de rol|role.playing|dungeons?|donjons? et dragons?|hexcrawl|pointcrawl|sandbox|bac a sable|"
                  r"carte de campagne|fiche de personnage)\b")
media = re.compile(r"\b(?:jeu[x]? de role|tabletop|scenarios? jouables?|fichier[s]? de regles|"
                   r"role.playing|miniatures?|monstres? jouables?|gamebook|livre.jeu|fiches? de personnages?)\b")
finance = re.compile(r"\b(?:financ\w*|co[uû]t|achat[s]?|euros|pourra|frais|cout|compris|"
                     r"lancement|fabrication|produire|publication|objectif|grandir|tirage|precommand|"
                     r"la collecte|remplacer|travaux|materiel)\b")
other = collections.Counter()
with (ROOT / f"suggested-{sys.argv[1]}.tsv").open("w") as out:
    for row in map(json.loads,(ROOT/"author-text.ndjson").open()):
        title = normalized(row["t"]+" "+row["p"])
        authored = row["f"] + row["d"]
        all_rewards = [p for _,t,p in row["r"]]
        reward = [p for offer in all_rewards for p in offer]
        if keep.search(title) or media.search(normalized(" ".join(authored+reward))):
            other["role_or_related_context"]+=1
            continue
        direct = family.search(title)
        factual = [p for p in row["f"] if family.search(normalized(p)) and finance.search(normalized(p))]
        description = [p for p in row["d"][:8] if family.search(normalized(p))]
        rewards = [p for p in reward if family.search(normalized(p))]
        if not (direct and (factual or description or rewards) or factual and rewards):
            continue
        values = [str(row["id"]),row["t"],row["p"][:150]]
        for choices in (factual,description,rewards):
            values.append(" / ".join(a[:125] for a in choices[:2]))
        print(*(v.replace("\n"," ").replace("\t"," ") for v in values),sep="\t",file=out)
        other["suggestions"]+=1
print(sys.argv[1],dict(other))
