"""Identify concrete non-target offers in archived project author titles and previews."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata

import reconcile

SCOPE_HOLD = re.compile(
    r"(?<!\w)(?:rpg\w*|jeux?|joueurs?|game\w*|gaming|jdr|juegos?|spiel\w*|cards?|cartes?|figurines?|miniatures?|"
    r"dnd|d&d|d20|hex\w*|maps?|mapping|dice|donjons?|dungeons?|role.?play\w*|ttrpg|table.?top|fantas\w*|"
    r"quest\w*|règles|rule\w*|sc[eé]narios?|creatures?|fictional world|worldbuild\w*|bard\w*|"
    r"playtests?|livre.jeu|companion|bundle|pack|cross.over|franchise|réédit\w*|"
    r"relanc\w*|re.launch\w*|rerun|retry|again|cancelled|canceled|doublon|nouvelle campagne|previous campaign|"
    r"remake|official adaptation|expansion|suppl[eé]ment\w*)(?!\w)", re.I
)

# A distinct object phrase or action + purpose. Required qualifiers are
# within the same source sentence so that a keyword alone cannot decide.
RULES = {
    "french_educational_or_care_facility": (
        r"\b(?:construction|réhabilitation|réouverture|ouverture|aménagement|rénovation|création|extension|financement|rénover|construire) (?:et [a-zé]+ )?(?:de |d['’]|pour |du |des )?(?:[ld]['’]|(?:un[e]?|notre|le|la|les|cette|ce|nouveau|nouvelle) ){0,3}(?:centre (?:d['’]hébergement|d['’]accueil|de soins|de santé|de formation)|clinique|dispensaire|orphelinat|école (?:primaire|publique|maternelle|de musique)|bibliothèque (?:municipale|scolaire)|puits (?:solaire|d['’]eau|au [\w-]+|pour [\w-]+)|salle[s]? de classe[s]?|jardin partagé|habitat (?:inclusif|participatif))\b"
    ),
    "french_opening_or_funding_food_shop": (
        r"\b(?:ouvrir|ouvrirons|ouverture|création|lancer|lancement|créer|reprendre|reprise|installation|aménager|installer|rénovation|aidez.nous à ouvrir) (?:de |d['’]|du |des )?(?:[ld]['’]|(?:un[e]?|notre|le|la|premier|première|nouveau|nouvelle) ){0,4}(?:restaurant|food.truck|pâtisserie|boulangerie|épicerie|crêperie|café (?:associatif|littéraire|culturel|solidaire)|salon (?:de thé|de coiffure)|fromagerie|brasserie|microbrasserie|torréfaction|auberge|librairie|boutique (?:en ligne|de [\w-]+))\b"
    ),
    "french_explicit_music_production": (
        r"\b(?:production|réalisation|tournage|pressage|fabrication|financement|financer|sortie|enregistrement|enregistrer|réaliser|produire|tourner|sortir) (?:de |d['’]|du )?(?:[ld]['’]|(?:un[e]?|notre|mon|son|le|la|ce|leur|premier|première|nouveau|nouvelle|deuxième|second) ){0,4}(?:clip (?:de|musical|vidéo)|disque (?:vinyle|de [\w-]+)|album (?:de musique|de chansons|studio|musical)|ep de [\w-]+)\b"
    ),
    "french_explicit_film_or_photo_offer": (
        r"\b(?:documentaire (?:sur|de [\w-]+|qui|consacré|photographique|expérimental|sonore)|film (?:documentaire|d['’]animation|de fin d['’]études|de fiction|sur le|sur la|sur les)|exposition (?:de photographie[s]?|de peinture[s]?|photos?|photographique|itinérante)|photographies? (?:argentiques?|aériennes?|de [\w-]+)|reportage (?:photographique|vidéo|sur [\w-]+))\b"
    ),
    "french_explicit_publishing": (
        r"\b(?:livre (?:de recettes|de cuisine|pour les enfants|d['’]art|illustré pour|sur [\w-]+|à destination des parents)|roman graphique (?:sur|qui|de [\w-]+)|recueil (?:de textes|de poésie|de poèmes|de nouvelles)|magazine (?:indépendant|bimestriel|culturel|de [\w-]+)|(?:presse|revue) (?:locale|indépendante|littéraire|scientifique))\b"
    ),
    "english_opening_or_funding_food_shop": (
        r"\b(?:help (?:us|me) (?:bring|launch|open|start|build|set up)|(?:open|launch|start|start up|build|expand|finance|fund|set up|opening|launching|starting|building|expanding|funding|creating|bringing)) (?:up |out )?(?:a |an |the |our |my |this |another |local |first |second |new |very own |own |neighborhood |mobile |small |craft |specialty |independent |community |brick.and.mortar ){0,8}(?:coffee shop|(?:coffee|cacao) roaster\w*|coffee bar|brewery|microbrewery|brewpub|food truck|restaurant|sandwich shop|bakery|bake shop|taco shop|pizzeria|pie shop|deli|ice cream (?:shop|parlor|parlour)|doughnut shop|bookstore|hair salon|barber shop)\b"
    ),
    "english_opening_or_funding_care_or_school": (
        r"\b(?:build\w*|construct\w*|open\w*|renovat\w*|equip\w*|rebuild\w*|reopen\w*|fund\w*|create|creating|launch\w*|establish\w*) (?:up )?(?:a |an |our |my |the |this |new |local |public |community |rural |small |primary |elementary |high |medical |children.s |animal ){0,8}(?:school in [\w-]+|school building|classroom(?:s)? for [\w-]+|library for [\w-]+|health (?:clinic|center|centre)|medical (?:clinic|center|centre)|animal shelter|orphanage|water well|homeless shelter|food pantry)\b"
    ),
    "english_explicit_publishing": (
        r"\b(?:books? about [\w-]+|(?:a|my|our|the|this) (?:cookbook|memoir|autobiography|biography|poetry book|poetry collection|recipe book|photography book|coffee.table book|picture book) (?:about|by|for|that|with|on|to|of|featuring) [\w-]+|(?:book|guide|manual) (?:on|to|for) (?:learn\w*|prepar\w*|cook\w*|bak\w*|garden\w*|sew\w*|knit\w*|repair\w*|journaling|raising|parenting|teaching|learning|paint\w*|photograph\w*|build\w* your own|liv\w* with)|(?:publish\w*|print\w*|writ\w*) (?:a|our|my|this|the) (?:first |new |next |illustra\w+ |100.page |non.fiction |children.s )*(?:cookbook|autobiography|memoir|biography|photobook|book of poems|book of recipes|poetry collection))\b"
    ),
    "english_direct_device_or_software": (
        r"\b(?:app(?:lication)? (?:for|to|that) (?:connect\w+ |help\w+ |allow\w+ ){0,2}(?:find\w* (?:a|your|local) (?:doctors?|plumbers?|parking|pet sitters?|hair salons?|restaurants?|taxi\w*)|learn\w* (?:a new language|spanish|english|french)|(?:remind\w* (?:people|you|users) to take (?:their|your) medication)|track\w* (?:your|their) (?:period|menstrual cycle|pregnancy|daily expenses|water consumption)|identify\w* (?:plant\w*|wildlife|stars|food allergies))|(?:device|sensor|alarm|monitor) (?:to|that|which) (?:detect\w* (?:smoke|water leaks?|gas leaks?)|prevent\w* (?:theft|water damage)|measure\w* (?:blood pressure|temperature|blood sugar|air quality)|alert\w* [\w ]+? (?:gas leak|smoke|carbon monoxide|flooding)))\b"
    ),
    "english_direct_musical_or_screen_performance": (
        r"\b(?:film school (?:thesis|project)|short comedy film|film (?:about|exploring|documenting) (?:the true story|the real lives|the everyday lives|the effects of|how [\w-]+|a group of)|(?:live|improv|stage|classical|chamber music|ballet|tap dance) (?:concert|production|recital|dance performance)|(?:comedy|improv|theater|theatre|dance|film) festival in [\w-]+|directed by [\w-]+ [\w-]+)\b"
    ),
    "specific_food_drink_or_hygiene_good": (
        r"\b(?:gluten.free (?:pasta|cakes?|cookies?|bread|granola|biscuit\w*|pastries)|sourdough (?:bread|starter)|vegan (?:cakes?|ice cream|butter|cheese|cookies?)|fair.trade (?:chocolate|coffee)|handcrafted (?:granola|soap|perfume|toiletries|candles)|organic (?:coffee beans|tea blends?|olive oil|cacao|chocolate|infant formula|fertili[sz]er)|(?:pain|farine) (?:bio|artisanale|au levain)|savon[s]? (?:saponifi[ée]s?|artisanaux|surgras)|(?:huile[s]? d['’]olive|café[s]? torréfié[s]?|biscuits? artisanaux|confitures? artisanales|pâte[s]? à tartiner)|(?:shampoo bar|conditioner bar) (?:for|made|with)|(?:toilet paper|toothpaste) (?:made|packaged|with))\b"
    ),
    "specific_physical_goods": (
        r"\b(?:insulated (?:travel mug|water bottle|lunch bag)|(?:electric|cordless|portable) (?:bicycle pump|air pump|coffee grinder|kettle|toothbrush|razor|vacuum cleaner|hair brush)|(?:foldable|folding) (?:stroller|wheelchair|baby carriage|bike trailer|clothes dryer|laundry rack)|(?:sustainable|reusable|refillable|washable) (?:menstrual cup|diaper[s]?|coffee filters?|paper towels?|baking liners?|food wraps?|silicone bags?|baby wipes|food containers?)|(?:veste[s]?|pantalon[s]?|chaussette[s]?|chaussure[s]?) (?:en laine mérinos|en lin|en coton bio|en chanvre|de randonnée)|(?:couche[s]? lavable[s]?|gourde[s]? isotherme[s]?|brosse[s]? à dents?|lunettes? de soleil) (?:en [\w-]+|pour [\w-]+|fabriqué[es]*))\b"
    ),
}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    _, accepted = reconcile.replay(args.repo, args.checkpoint)
    root = args.repo/reconcile.CROWDFUNDING
    holds = set()
    for path in sorted(root.glob("*-crowdfunding-65/*-holds-*.ndjson")):
        for record in reconcile.read(path):
            identity, _ = reconcile.record_identity(record, path)
            holds.add(identity)
    rules = [(name, re.compile(pattern, re.I)) for name, pattern in RULES.items()]
    reader = gzip.open if args.source.suffix == ".gz" else open
    tally = Counter()
    with reader(args.source, "rt", encoding="utf-8") as file:
        for line in file:
            row = json.loads(line)
            identity, _ = reconcile.record_identity(row, args.source)
            if identity in accepted or identity in holds:
                continue
            title = unicodedata.normalize("NFKC", row["title"])
            pitch = unicodedata.normalize("NFKC", row["pitch"])
            if SCOPE_HOLD.search(title + " " + pitch):
                continue
            matches = [(rule, match.group()) for rule, pattern in rules if (match := pattern.search(pitch))]
            if matches:
                rule, evidence = matches[0]
                print(json.dumps({**row,"rule":rule,"explicit_source_phrase":evidence,"status":"candidate"},ensure_ascii=False))
                tally[rule] += 1
    print(json.dumps(dict(tally),ensure_ascii=False),file=sys.stderr)

if __name__ == "__main__":
    main()
