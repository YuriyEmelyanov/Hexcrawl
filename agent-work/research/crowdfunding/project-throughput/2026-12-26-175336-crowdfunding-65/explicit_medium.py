"""Generate review candidates with separate explicit deliverable signals in title and pitch."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit
RULES = (
    ("music_recording", r"\b(?:album|disque|disco|plattenaufnahme|tonträger|cd|vinyl|vinyle|vinilo|musikvideo|clip musical)\b",
     r"\b(?:enregistr\w+ (?:notre|mon|son|un|le|leur|ce) (?:premier |première |nouveau |nouvelle )?(?:album|ep|cd|disque)|grab\w+ (?:mi|nuestro|el|su|un) (?:primer |próximo |nuevo )?(?:álbum|disco|ep|cd)|registr\w+ (?:il|un|mio|nostro) (?:primo |nuovo )?(?:album|disco)|(?:musik|musikalbum|musikvideo|schallplatte|studioalbum).{0,55}(?:aufnehmen|aufnahme|veröffentlich\w+|produzier\w+)|(?:release|record|press|produce)\w* (?:on |to )?(?:my|our|a|the|this) (?:first |debut |next |new |latest |second |original )?(?:acoustic |solo |studio |vinyl |live )?(?:album|music video|vinyl record|sound recording))\b"),
    ("film_screen_production", r"\b(?:documentaire|dokumentarfilm|kurzfilm|cortometraje|largometraje|documental|cortometraggio|court.métrage|long.métrage|documentary|feature film|short film|nonfiction film|graduation film)\b",
     r"\b(?:tournage|documentair\w+|monter (?:le|un|ce|notre) film|réalis\w+|post.production|cinéma|filma\w+|largometra\w+|cortometra\w+|documental|film\w+|footage|director|cinematograph\w+|regia|montaggio|spielfilm|schnitt|filmaufnahmen|dreharbeit\w+)\b"),
    ("physical_clothing", r"\b(?:sweater|shoes|boots|raincoat|hoodie|t.shirts?|gloves|blazer|pullover|chapeau|chaussettes|chaussures|veste|jupe|manteau|baskets?|sweat|chaqueta|camisetas?|zapatillas|sombrero|schuhe|jacke|handschuhe)\b",
     r"(?:\b(?:merino|cashmere|organisch\w* baumwolle|organic cotton|algodón orgánico|coton bio|coton biologique|chanvre|denim|recycled polyester|vegan leather|cuir végétal|made in france|hecho a mano|fabricad\w+ en|made in portugal|cousu\w* (?:main|en)|tailored to measure|waterproof fabric|printed on cotton|schirmmütze|naturleder)\b)"),
    ("primary_food_or_drink", r"\b(?:microbrasserie|microcervecería|boulangerie|camion pizza|food truck|rotisserie|bakery|microbrewery|juice bar|food pantry|coffee roastery|confiserie|bäckerei|konditorei|panadería|pastelería|chocolaterie|café torréfacteur)\b",
     r"\b(?:pain au levain|pains? (?:bio|artisan\w+)|sourdough|ferment\w+|craft beer|bières? artisan\w+|artesanal|brassa\w+|torréfi\w+|coffee roasting|donuts?|baked from scratch|backwaren|brötchen|cupcakes?|pâtisserie\w*|recipes|fèves de cacao|cacao beans|organic produce|fournil|farine|four à pain|home baked|oven baked)\b"),
    ("specified_business_device", r"\b(?:hearing aid|washing machine|laundry machine|vacuum cleaner|food thermometer|pressure cooker|bike lock|bicycle lock|natural toothpaste|desk lamp|table lamp|charging cable|phone charger|battery charger|water filter|air filter|air purifier|oxygen concentrator|door lock|home security camera|electric toothbrush|dog leash|dog collar|travel mug|power socket|led light|solar charger|light switch|power bank|bicycle pump|selfie stick|portable fan|thermostat)\b",
     r"\b(?:charging|wireless|electri\w+|lens|bluetooth|filter\w*|cable|cord|power|batter\w+|usb|app.connect\w*|portabl\w*|liters?|fahrenheit|temperature|waterproof|compact|design\w*|simply|reusabl\w*|wash\w*|voltage|adjustable|duration|indicator|switch|dog\w*|carabiner|fitness|sustainabl\w*|environment\w*)\b"),
    ("specified_charitable_expense", r"\b(?:aidez|aidons|soutien|solidarit[ée]|solidari[dt]ad|fundrais\w*|donat\w*|school|orphelinat|escolar|hound rescue|animal shelter|tierheim|tierschutz)\b",
     r"\b(?:constru\w+ (?:une école|une crèche|un centre médical)|scolarisa\w+|school supplies|medical expenses|animal rescue shelter|veterinary bills|veterinary care|frais vétérinaires|animals? in need|rescue dogs|medical treatment|gast\w+ médic\w+|gastos veterinarios|schulmaterial|tierarztkosten|rescate de animales|classe[s]? à rénover)\b"),
    ("performing_arts", r"\b(?:danse contemporaine|spectacle de danse|dance recital|ballet recital|tanzfestival|tanztheater|dance festival|theatre festival|theater festival|festival de teatro|festival de spectacle|festival de danse|festival de théâtre)\b",
     r"\b(?:compagnie|danseur\w*|ballet|spectacle|chor[eé]gra\w+|choreograph\w*|dancer\w*|premi[eè]re|tanz\w+|bühne|escenario|teatro|improvis\w+|performance\w*|programmation|dance company|concert|en scène)\b"),
)
CROSS_SCOPE = re.compile(r"\b(?:rpg\w*|jeu\w*|game\w*|spiel\w*|juegos?|cards?|figurines?|miniatures?|jdr|dnd|d&d|kit|hex\w*|map\w*|carte\w*|dice|donjon\w*|dungeon\w*|role.?play\w*|ttrpg|table.?top|fantas\w*|playtest\w*|livre.jeu|companion|bundle|pack|cross.over|franchise|réédit\w*|relanc\w*|re.launch\w*|rerun|again|cancelled|canceled|doublon|nouvelle campagne|previous campaign|fan.film|remake|commission\w*)\b", re.I)
def project_route(url):
    return urlsplit(url).path.strip("/").casefold()
def normalize(text):
    return unicodedata.normalize("NFKC", text)
def records(path):
    reader = gzip.open if path.suffix == ".gz" else open
    with reader(path, "rt", encoding="utf-8") as file:
        for line in file:
            yield json.loads(line)
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("index", type=Path)
    parser.add_argument("guard_files", type=Path, nargs="*")
    args = parser.parse_args()
    ids = set()
    routes = set()
    for path in args.guard_files:
        for row in records(path):
            ids.add((row["platform"], str(row["native_id"])))
            routes.add((row["platform"], project_route(row["canonical_url"])))
    rules = [(name, re.compile(title, re.I), re.compile(pitch, re.I))
             for name, title, pitch in RULES]
    tally = Counter()
    for row in records(args.index):
        if (row["platform"], str(row["native_id"])) in ids:
            continue
        if (row["platform"], project_route(row["canonical_url"])) in routes:
            continue
        title = normalize(row["title"])
        pitch = normalize(row["pitch"])
        if CROSS_SCOPE.search(title + " " + pitch):
            continue
        matches = []
        for name, title_rule, pitch_rule in rules:
            title_match = title_rule.search(title)
            pitch_match = pitch_rule.search(pitch)
            if title_match and pitch_match:
                matches.append((name, title_match.group(), pitch_match.group()))
        if len(matches) != 1:
            continue
        name, title_match, pitch_match = matches[0]
        print(json.dumps({**row, "rule": name, "title_match": title_match,
                          "pitch_match": pitch_match}, ensure_ascii=False))
        tally[name] += 1
if __name__ == "__main__":
    main()
