"""Find source phrases with specific deliverables across Kickstarter categories and Ulule."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import unicodedata

import reconcile

# Require a specific deliverable and a direct description of the production,
# launch or service. Bare thematic terms and platform categories never qualify.
RULES = {
    "screen_production": (
        r"\b(?:short film|feature film|documentary film|student film|graduation film|animated short|independent film|feature.length documentary|court.métrage|long.métrage|film documentaire)\b",
        r"\b(?:directed by|filmed in|fiction film|documentary (?:about|exploring|following)|(?:film|shoot|edit|finish|produce|complete|fund) (?:our|my|a|the|this) (?:[\w-]+ ){0,4}(?:film|documentary)|post.production|cinematographer|film school|film festival|tournage|réalisé par|scénariste|soutenir la réalisation)\b",
    ),
    "music_release": (
        r"\b(?:studio album|full.length album|debut album|(?:our|my|his|her|their) (?:first|new|next|debut|second|third|fourth|second studio|first solo|first full.length|full.length) (?:album|ep)|(?:first|new|premier|nouveau) (?:album|disque)|(?:notre|mon) (?:album|ep)|(?:vinyl|vinyle) (?:record|pressing))\b",
        r"\b(?:music|songs?|studio|musicien\w*|chansons?|musical|mixing|mastering|producing|recording|recorded|release|releasing|pressing|enregistr\w+|sortie|musique|autoprodu\w+|compos\w+|mixage|vinyle)\b",
    ),
    "physical_food_business": (
        r"\b(?:bakery|food truck|coffee (?:shop|roastery)|brewery|ice cream (?:shop|parlor|parlour)|pizza restaurant|microbrasserie|boulangerie|camion (?:pizza|restaurant)|pâtisserie|restaurant végétalien)\b",
        r"\b(?:commercial kitchen|menu|espresso|sourdough|baking|roast\w*|food|pastries|brew\w*|cooking|serving|pizza|open\w* (?:a|our|my|the)|artisan\w*|farine|cuisson|pains?|cuisine|ouvr\w*|ouverture|levain|bière|torréfi\w*|ingrédients)\b",
    ),
    "printed_poetry_or_cookbook": (
        r"\b(?:cookbook|recipe book|poetry (?:collection|anthology|chapbook|book)|collection of poems|recueil (?:de poèmes|poétique)|livre de recettes)\b",
        r"\b(?:recipes?|cooking|baking|food|culinary|cook|publish|publication|printed|poems?|poetry|poet|verses|éditions?|recettes|cuisine|poème[s]?|poésie|publication|impression)\b",
    ),
    "physical_clothing": (
        r"\b(?:running shoes|trail shoes|dress shoes|cycling jersey|cycling shorts|waterproof jacket|leather boots|leather shoes|merino socks|organic cotton t.shirts?|t.\s?shirts? en coton|chaussures de course|chaussettes en laine|veste imperméable|baskets en cuir)\b",
        r"\b(?:shoe\w*|feet|footwear|fabrics?|recycled|manufactur\w*|denim|leather|cotton|polyester|fibers?|waterproof|cyclists?|artisan\w*|confort|fabrication|cuir|coton|fibres?|recycl\w+|imperméab\w+|éco.conç\w+)\b",
    ),
    "home_equipment": (
        r"\b(?:electric kettle|washing machine|robot(?:ic)? vacuum|vacuum cleaner|dishwasher|air purifier|conditioner unit|cordless drill|electronic thermostat|pizza oven|coffee grinder|espresso machine|electric toothbrush|handheld vacuum|outdoor grill|hair dryer|mechanical keyboard|coffee roaster|aspirateur robot|machine à laver|moulin à café|purificateur d.air)\b",
        r"\b(?:manufactur\w*|cordless|electric\w*|kitchen|coffee|brew\w*|grounds|pizza|thermostat|appliance|energy|portable|wireless|valves?|temperature|pumps?|filter\w*|watt\w*|battery|heating|motor|oven|efficient|cuisson|cuisine|moteur|électri\w*|chauff\w*|filt\w+|autonom\w+)\b",
    ),
    "local_live_production": (
        r"\b(?:ballet recital|dance recital|theatrical production|theatre production|solo recital|live concert|choral concert|dance performance|ballet production|live stage play|spectacle de danse|spectacle de théâtre|concert symphonique)\b",
        r"\b(?:theat\w*|perform\w*|music\w*|ballet|dance|dancers?|stage|rehears\w*|venues?|ticket\w*|premi[èe]re|musiqu\w*|concert\w*|théâtr\w*|chorégraph\w*|spectacle|scène|danse\w*)\b",
    ),
    "direct_care_fundraiser": (
        r"\b(?:veterinary bills|veterinary care|frais vétérinaires|school supplies|medical expenses|animal shelter|rescue dogs|matériel scolaire|soins vétérinaires)\b",
        r"\b(?:pay (?:for|off)|charit\w*|donat\w*|non.profit|vet(?:erinar\w+)?|animal\w*|surgery|student\w*|child\w*|medical|treatment|dons?|financ\w*|chiens?|chats?|association|orphelinat|enfants?|scolar\w*)\b",
    ),
}

HOLD = re.compile(
    r"(?<!\w)(?:rpg\w*|jeu\w*|games?|gaming|jdr|juegos?|spiel\w*|cards?|cartes?|figurines?|miniatures?|"
    r"dnd|d&d|d20|kit|hex\w*|map\w*|dice|donjons?|dungeons?|role.?play\w*|ttrpg|table.?top|fantas\w*|"
    r"quest\w*|règles|rule\w*|sc[eé]narios?|creatures?|fictional world|worldbuild\w*|"
    r"playtests?|livre.jeu|companion|bundle|pack|cross.over|franchise|réédit\w*|"
    r"relanc\w*|re.launch\w*|rerun|retry|again|cancelled|canceled|doublon|nouvelle campagne|previous campaign|"
    r"fan.film|remake|official adaptation|expansion|suppl[eé]ment\w*)(?!\w)", re.I
)


def records(path):
    reader = gzip.open if path.suffix == ".gz" else open
    with reader(path, "rt", encoding="utf-8") as file:
        for line in file:
            yield json.loads(line)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("source", type=Path)
    parser.add_argument("--cohort", choices=["early", "later", "all"], default="all")
    args = parser.parse_args()
    _, accepted = reconcile.replay(args.repo, args.checkpoint)
    rules = [(name, re.compile(offer, re.I), re.compile(production, re.I))
             for name, (offer, production) in RULES.items()]
    counts = Counter()
    for row in records(args.source):
        key = reconcile.record_identity(row, args.source)[0]
        if key in accepted:
            continue
        early = row["launch_utc"][:4] <= "2018"
        if args.cohort != "all" and early != (args.cohort == "early"):
            continue
        title = unicodedata.normalize("NFKC", row["title"])
        pitch = unicodedata.normalize("NFKC", row["pitch"])
        if len(pitch.split()) < 11 or HOLD.search(title + " " + pitch):
            continue
        hits = []
        for label, offer, production in rules:
            direct = offer.search(pitch)
            if direct is None:
                continue
            context = production.search(pitch[:direct.start()] + " " + pitch[direct.end():])
            if context is not None:
                hits.append((label, direct.group(), context.group()))
        if len(hits) == 1:
            label, offer, context = hits[0]
            print(json.dumps({**row, "rule": label, "offer_phrase": offer,
                              "context_phrase": context, "status": "candidate"}, ensure_ascii=False))
            counts[label] += 1
    print(json.dumps(dict(counts)), file=__import__("sys").stderr)


if __name__ == "__main__":
    main()
