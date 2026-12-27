"""Resolve archived hold rows when the description names a distinct funded activity."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import random
import re
import sys

from ulule_explicit_funding import clean, protect
from ulule_campaign_context import SCOPE, terms

TABLETOP = terms(
    r"juegos? de rol|jeu[x]? de r[oô]les?|manual de rol|rol de mesa|mundo abierto|"
    r"ambientaci[oó]n para|reglas de juego|dado de|mapas hexagonales|mapas? del mundo|"
    r"giochi? di ruolo|giocatori di ruolo|mappe? esagonal\w*|gioco da tavolo|"
    r"rollensp[iî]el\w*|rollenspiel|rollenspiels?|spielregeln|"
    r"rollenspel\w*|bordspel\w*|hexagon\w* (?:grid|map|tiles?|kar[td]\w*)|"
    r"esagoni|hexcrawl\w*|pointcrawl\w*|ludo.?[eé]ducatif|"
    r"parcours ludique imprimable|mise en jeu des personnages|"
    r"r[eè]gles et univers|atlas fantasy|atlas imaginaire|"
    r"kit narratif|carte de campagne|g[eé]n[eé]ration proc[eé]durale des cartes|"
    r"adventures? for your players|jeu de strat[eé]gie|moteur de jeu|"
    r"d[eé]cors? de jeu|d[eé]cors? modulables?|for dungeon masters|"
    r"escape game|escape room in a box|escape book|livre interactif|"
    r"open.world|joue?z sur un plateau|r[eé]compenses? incluant des jeux"
)
FAMILIES = (
    (
        "film, documentaire ou série à scénario composé et équipe identifiée",
        r"court.m[eé]trage|long.m[eé]trage|film documentaire|"
        r"documentaire de|[eé]quipe de tournage|"
        r"sc[eé]nario du film|sc[eé]nario et r[eé]alisation|"
        r"s[eé]rie documentaire|un film r[eé]alis[eé] par|"
        r"un film de fiction|premier film|"
        r"tournage d'un film|web.s[eé]rie|"
        r"court film|documental sobre|largometraje|"
        r"cortometraje|documentario|cortometraggio|"
        r"film documentaire|documentary film|feature film|short film",
        r"(?:location|achat|louer) (?:du |de |d'une |des |d'un )?"
        r"(?:mat[eé]riel de tournage|studio|cam[eé]ra|plateau de tournage)|"
        r"post.production|[eé]talonnage|cam[eé]ra\w*|prise de son|"
        r"costumes? du film|frais de tournage|"
        r"sous.titrage|salaire des acteurs|nourrir l'[eé]quipe|"
        r"transports? des acteurs|montage du film|"
        r"construction des d[eé]cors|maquillage|"
        r"projection en salle|r[eé]gie du tournage|"
        r"subtitula\w+|postproducci[oó]n|costes de rodaje|"
        r"post.produzione|sottotitol\w*|noleggio attrezzature|"
        r"camera rental|costs of filming|post.production costs",
    ),
    (
        "édition de lecture avec impression et spécification de l'ouvrage",
        r"roman (?:illustr[eé]|historique|graphique|fantastique|jeunesse|"
        r"policier|autobiographique|de fantasy|de science.fiction)|"
        r"recueil de (?:contes|textes|po[eè]mes|nouvelles|po[eé]sie)|"
        r"livres? (?:de photographies|de recettes|de cuisine|jeunesse|"
        r"pour enfants|illustr[eé]\w*)|"
        r"bande dessin[eé]e|[eé]dition (?:du |d'un )?magazine|"
        r"roman[s]? de [a-z]+ pages|album jeunesse|"
        r"novela gr[aá]fica|c[oó]mic [a-z]+|libr[oi] ilustrad\w*|"
        r"romanzo illustrato|albo illustrato|romanzo storico|"
        r"picture book|photobook|graphic novel|poetry collection",
        r"impression|imprimer\w*|imprimeur|fabrication du livre|"
        r"tirage (?:de|du)|exp[eé]dition des livres|"
        r"couverture (?:rigide|souple|reli[eé]e)|"
        r"\d+\s+exemplaires?|"
        r"impresi[oó]n|\d+ ejemplares|"
        r"stampa del libro|tiratura|\d+ copie|"
        r"printing costs|print \d+ copies|book binding",
    ),
    (
        "enregistrement ou pressage d'une œuvre sonore",
        r"premier album|nouvel album|premier ep|"
        r"notre album|mon album|premier disque|"
        r"groupe de (?:rock|jazz|metal|blues|folk|musique)|"
        r"album (?:de [a-z]+ chansons|musical|de chansons|de musique)|"
        r"disque de jazz|ep studio|album de [a-z]+ titres|"
        r"primer [aá]lbum|disco musical|album musicale|debut album|studio album",
        r"mixage|mastering|masteuris\w*|studio d.enregistrement|"
        r"location du studio|ing[eé]nieur du son|prises de son|"
        r"pressage (?:des|du|de)|pochettes? d.album|"
        r"press\w* (?:le|des) (?:disques?|vinyles?|cd)|"
        r"enregistrer (?:l.album|le disque|l.ep|les titres)|"
        r"produire le disque|grabaci[oó]n|noleggio studio|"
        r"studio (?:recording|time)|mixing costs|vinyl pressing",
    ),
    (
        "activité réelle conduite dans un lieu ou auprès d'un public désigné",
        r"(?:cabane|maison|[eé]cole|pont|salle de classe) (?:du |de la |pour )"
        r"(?:p[eê]cheur|village|enfants|quartier)|"
        r"chantier (?:solidaire|participatif|de r[eé]novation)|"
        r"restaurant solidaire|ferme laiti[eè]re|ferme (?:urbaine|laiti[eè]re|solidaire)|"
        r"mara[iî]chage|[eé]levage (?:de|des)|"
        r"recueil d'eau de pluie|eau potable|"
        r"distribution alimentaire|repas pour les sans.abri|"
        r"jardin communautaire|centre de soins|"
        r"fournitures scolaires|aide aux apiculteurs|"
        r"local (?:commercial|associatif)|"
        r"concerts? de soutien|programmation musicale|"
        r"festival (?:du |de |d')?(?:cin[eé]ma|jazz|musique|danse)|"
        r"pi[eè]ce de th[eé][aâ]tre|spectacle vivant|"
        r"agroecolog[ií]a|agua de lluvia|escuela primaria|village school",
        r"travaux|remise en [eé]tat|construction|b[aâ]timent|"
        r"location|[eé]quipement|outils?|nourriture|"
        r"mat[eé]riaux|r[eé]nov\w*|"
        r"r[eé]mun[eé]rer les artistes|cachets? des artistes|"
        r"billets? de spectacles?|frais de transport|"
        r"salle (?:de concert|de spectacle)|technique et lumi[eè]res?|"
        r"toiture|chauffage|r[eé]coltes?|semences?|"
        r"achat du mat[eé]riel|mat[eé]riel agricole|"
        r"cour d.[eé]cole|mobiliers?|mains? d.œuvre|"
        r"transporte|tanques? de|construcci[oó]n|material escolar",
    ),
)
RULES = [(key, terms(product), terms(cost)) for key, product, cost in FAMILIES]
FUNDING = terms(r"collecte|fonds|finan[çc]\w*|crowdfunding|"
                r"budget|[eé]conomies|participation|"
                r"frais|co[uû]ts?|vos dons|vos contributions|"
                r"servira|permet\w*|d[eé]pens\w*|"
                r"contrib\w*|payer|montant|"
                r"levantamiento|presupuesto|aportaci[oó]n|"
                r"obiettiv\w+|costi|budget|fundraising")
CONFLICT = terms(r"notre pr[eé]c[eé]dent projet|pr[eé]c[eé]dente campagne|ancienne campagne|"
                 r"our previous campaign|campagna precedente|campaña anterior")


def view(match, width=100):
    return match.string[max(0, match.start() - width): match.end() + width]


def classify(row):
    if row.get("status") != "retrieved":
        return None
    description, funding = (clean(row.get(k)) for k in ("campaign_description", "campaign_uses"))
    title = clean(row.get("title")) + " " + clean(row.get("pitch"))
    text = " ".join((title, description, funding))
    if len(description.split()) < 14 or len(funding.split()) < 8:
        return None
    if protect.search(text) or SCOPE.search(text) or TABLETOP.search(text):
        return None
    if not FUNDING.search(funding):
        return None
    for name, product, cost in RULES:
        main_offer = product.search(title + " " + description[:1800])
        expense = cost.search(funding)
        if not (main_offer and expense) or CONFLICT.search(view(main_offer)) or CONFLICT.search(view(expense)):
            continue
        result = {k: v for k, v in row.items() if k not in ("campaign_description", "campaign_uses")}
        return dict(result, status="excluded_explicit_non_target_offer", rule=name,
                    offer_witness=main_offer.group(), source_excerpt=view(main_offer),
                    funding_witness=expense.group(), funding_excerpt=view(expense))
    return None


def main():
    source, output, qa, *prior = map(Path, sys.argv[1:])
    closed = {row["native_id"] for p in prior for row in map(json.loads, p.open())
              if row["platform"] == "Ulule"}
    counts = Counter()
    groups = defaultdict(list)
    with source.open() as stream, output.open("w") as out:
        for line in stream:
            if not line.endswith("\n"):
                break
            row = json.loads(line)
            if row["native_id"] in closed:
                continue
            if decision := classify(row):
                rule = decision["rule"]
                counts[rule] += 1
                groups[rule].append([row["native_id"], row["title"],
                                     decision["source_excerpt"], decision["funding_excerpt"]])
                print(json.dumps(decision, ensure_ascii=False), file=out)
    rng = random.Random(48731)
    qa.write_text(json.dumps({"counts": counts, "samples": {
        rule: rng.sample(values, min(len(values), 32)) for rule, values in groups.items()
    }},ensure_ascii=False,indent=2)+"\n")


if __name__ == "__main__":
    main()
