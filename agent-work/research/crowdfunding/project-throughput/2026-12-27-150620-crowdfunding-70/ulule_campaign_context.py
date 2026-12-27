"""Recognize direct campaign funding statements with a second creator-authored witness."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import random
import re
import sys

from ulule_explicit_funding import clean, protect


def terms(value):
    return re.compile(r"\b(?:" + value + r")\b", re.I)


SCOPE = terms(
    r"livres?.jeux?|r[eé]cits interactifs?|choisir la suite|"
    r"jeux? dont vous [êe]tes|"
    r"cartographie d'un monde|cartographier un univers|"
    r"roleplay\w*|tabletop\w*|wargame\w*|"
    r"tour de jeu|jouer un personnage|aventure [aà] jouer|"
    r"plateau modulable|plateau hexagonal|"
    r"carte de campagne|cartes de rencontre|"
    r"r[eè]gles et sc[eé]narios|"
    r"jeu de r[oô]le grandeur nature|"
    r"jeu narratif|cr[eé]er des mondes|"
    r"bonus (?:un jeu|jeu de plateau|jeu de r[oô]le)|"
    r"m[oö]rk borg|pathfinder|mausritter|warhammer|"
    r"jeu de strat[eé]gie|meneurs? de jeu|jeu de figurines"
)
PURPOSE = terms(
    r"financement\w*|financer|participez [aà]|vos (?:dons?|contributions?|soutiens?)|"
    r"gr[aâ]ce [àa] vous|les fonds|la collecte|besoin de|couvrir|payer|"
    r"nous permettra|permettre de|prix de la|frais de|"
    r"location de|co[uû]ts?|budget|objectif|paliers?|achat|"
    r"faire imprimer|nous voulons imprimer|aidez.nous|"
    r"contribu\w*|permet\w*|"
    r"financiaci[oó]n|financiar|presupuesto|aportaci[oó]n|"
    r"les d[eé]penses|argent r[eé]colt[eé]"
)
FAMILIES = (
    (
        "film financé avec technique de tournage ou diffusion",
        r"le film|du film|un film|notre film|ce film|"
        r"court.m[eé]trage|long.m[eé]trage|documentaire|"
        r"film d'animation|film de fin d'[eé]tudes|"
        r"web.s[eé]rie|pel[ií]cula|cortometraje|proyecci[oó]n del film",
        r"d[eé]cor\w* du film|tournage|cin[eé]ma|chef op[eé]rateur|"
        r"projection|cam[eé]ra|actrices?|acteurs?|images tourn[eé]es|"
        r"montage|[eé]talonnage|techniciens?|location de mat[eé]riel|"
        r"fin de tournage|post.production|cadreurs?|film[eé]|"
        r"distribution en salles|com[eé]diens?|festival\w*|"
        r"pel[ií]cula documental|postproducci[oó]n|pel[ií]cula|"
        r"subtitula\w+|rodaje|"
        r"frais de location du lieu|d[eé]cor|sous.titrage",
    ),
    (
        "tirage de livre avec spécification physique",
        r"impression (?:(?:et exp[eé]dition |et diffusion ))?(?:du|des|d'un|de ce|de mon|de notre) "
        r"(?:premier |second |nouveau |nouvel )?(?:livres?|ouvrages?|romans?|albums?|"
        r"bande dessin[eé]e|manga\w*|recueils?|livrets?|revues?)|"
        r"imprimer (?:mon|notre|le|ce|un|des|les) (?:premier |second |nouvel |nouveau )?"
        r"(?:livres?|romans?|albums?|tomes?|ouvrages?|recueils?)|"
        r"tirage (?:du|de mon|de notre|d'un) (?:livre|ouvrage|roman|album|manga|recueil)",
        r"\d+\s+(?:exemplaires?|pages?)|"
        r"couverture (?:rigide|souple|cartonn[eé]e|[eé]paisse)|"
        r"imprimeur\w*|impression des livres|cr[eé]er une couverture|auto.[eé]dition|"
        r"livre[s]? en version papier|papier couch[eé]|"
        r"reliure|num[eé]rot[eé]s|imprim\w* en (?:quadrichromie|couleur)|"
        r"bon [àa] tirer|livraison|exp[eé]dition|frais d'envoi|"
        r"frais d'impression|mise en page|design du livre|"
        r"publication de l'ouvrage",
    ),
    (
        "concert ou album avec frais de studio, cachets ou scène",
        r"enregistrement(?: et la production)? d(?:u|e mon|e notre|e cet|e l') album|"
        r"(?:le|notre|mon) (?:nouveau |premier )?(?:album|ep|cd|disque)|"
        r"studio d'enregistrement|pressage des (?:vinyles?|cd)|"
        r"concert[ s]|r[eé]cital[ s]|orchestre[ s]|"
        r"tourn[eé]e(?: musicale| des concerts| de concerts)",
        r"mixage|mastering|studio d'enregistrement|"
        r"prises? de son[s]?|pressage|disque[s]? vinyle[s]?|"
        r"fabrication des cd|duplication du cd|"
        r"musiciens?|cachets?|r[eé]p[eé]titions?|"
        r"location de (?:la salle|salle|studio|l'espace)|"
        r"distributeurs? musicaux|scène|billetterie|"
        r"concerts? en salle|instruments de musique",
    ),
    (
        "déplacement ou travaux humanitaires réels",
        r"projet (?:humanitaire|[eé]ducatif|solidaire)|"
        r"mission (?:humanitaire|d'[eé]ducation|de solidarit[eé])|"
        r"cr[eé]ation (?:d'une |de la )?(?:ferme laiti[eè]re|[eé]cole|cantine)|"
        r"r[eé]novation (?:des|d'une|de l') (?:[eé]coles?|b[aâ]timents?|"
        r"habitations?|maisons?)|"
        r"refuge pour animaux|enfants dans le besoin|"
        r"convoi alimentaire|distribution de repas|"
        r"voyage scolaire|classe de neige|b[eé]n[eé]volat [àa]|"
        r"associations? humanitaire\w*",
        r"billets? d'avion|transport\w*|mat[ée]riels? (?:scolaires?|de construction|"
        r"m[eé]dicaux?|p[eé]dagogiques?)|marchandises|"
        r"b[aâ]timents?|nourriture|h[eé]bergements?|d[eé]placement[s]?|"
        r"travaux|salles de classe|mati[eè]res premi[eè]res|"
        r"ouvriers?|b[eé]n[eé]vole\w*|v[eé]hicules?|repas|"
        r"frais de voyage|achats? des outils",
    ),
    (
        "atelier de fabrication, boutique ou équipement avec objet concret",
        r"machines? [aà] coudre|imprimante[s]? 3d|"
        r"four[s]? de boulangerie|robot[s]? p[aâ]tissier|"
        r"machine [aà] caf[eé]|machine [aà] broder|"
        r"atelier de couture|atelier de c[eé]ramique|"
        r"presse (?:typographique|[aà] chaud)|"
        r"boutique de v[eê]tements?|boutique de pr[eê]t.[aà].porter|"
        r"cuisine professionnelle|camion frigorifique|"
        r"boutique (?:de savons|de cosm[eé]tiques)|"
        r"local (?:pour la|de la) (?:boulangerie|brasserie|p[aâ]tisserie)|"
        r"(?:production|fabrication) (?:de|du) (?:savons?|bougies?|couteaux de cuisine|"
        r"chocolats?|fromage|p[aâ]tisseries?|"
        r"produits? de beaut[eé]|bijoux|cookies|baskets?)",
        r"professionnelle?|fournisseurs?|am[eé]nagement|tissu\w*|mati[eè]res? premi[eè]res?|"
        r"v[eê]tements?|cuisson|stocks?|fabric\w+|emballage\w*|"
        r"installation|[eé]quipement|travaux|investissement|"
        r"lancement|achat|acheter|acquisition|cr[eé]er|"
        r"coton|c[eé]ramique|coudre|vernis[s]?age|\d+\s*(?:kg|litres?|m[eè]tres?)",
    ),
)
RULES = [(rule, terms(thing), terms(detail)) for rule, thing, detail in FAMILIES]
HISTORICAL = terms(r"pr[eé]c[eé]dente campagne|campagne pr[eé]c[eé]dente|ancienne campagne|"
                   r"collecte ant[eé]rieure|projet pr[eé]c[eé]dent|pour le projet suivant|"
                   r"ancien tournage|si jamais|en cas d'[eé]chec")


def classify(row):
    if row.get("status") != "retrieved":
        return None
    description, funding = (clean(row.get(k)) for k in ("campaign_description", "campaign_uses"))
    title = clean(row.get("title")) + " " + clean(row.get("pitch"))
    all_text = " ".join((title, description, funding))
    if len(description.split()) < 14 or len(funding.split()) < 8:
        return None
    if protect.search(all_text) or SCOPE.search(all_text):
        return None
    if not PURPOSE.search(funding):
        return None
    for rule, thing, detail in RULES:
        offer = thing.search(funding)
        if not offer:
            continue
        funding_excerpt = funding[max(0, offer.start() - 115):offer.end() + 180]
        if HISTORICAL.search(funding_excerpt):
            continue
        corroboration = detail.search(description + " " + title)
        if not corroboration:
            continue
        source_excerpt = corroboration.string[max(0, corroboration.start()-55):corroboration.end()+115]
        result = {k: v for k, v in row.items() if k not in ("campaign_description", "campaign_uses")}
        return dict(result, status="excluded_explicit_non_target_offer",
                    rule=rule, funding_offer=offer.group(), source_detail=corroboration.group(),
                    funding_excerpt=funding_excerpt, source_excerpt=source_excerpt)
    return None


def main():
    source, output, audit = map(Path, sys.argv[1:4])
    counts = Counter()
    groups = defaultdict(list)
    with source.open() as file, output.open("w") as out:
        for line in file:
            if row := classify(json.loads(line)):
                counts[row["rule"]] += 1
                groups[row["rule"]].append([row[k] for k in ("native_id", "title", "funding_excerpt",
                                                             "source_excerpt")])
                print(json.dumps(row, ensure_ascii=False), file=out)
    rng = random.Random(4877)
    audit.write_text(json.dumps({
        "counts": counts,
        "samples": {k: rng.sample(values, min(len(values), 26)) for k, values in groups.items()}
    }, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
