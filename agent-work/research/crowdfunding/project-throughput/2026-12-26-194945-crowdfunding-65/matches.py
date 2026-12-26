"""Find creator previews naming a measurable service or a concrete deliverable."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata

import reconcile
from direct_offers import SCOPE_HOLD

# Each expression narrows possible work. A separate usable phrase must
# occur in the creator pitch or profile, and entries are reviewed afterward.
FORMATS = {
    "factual_media": (
        r"\b(?:documentary|news(?:paper|letter)|magazine|periodical|reportage|documentaire|newspaper|photobook|photo book|film|podcast|webseries|revue|livre.photo|film.de fin d.etudes)\b",
        r"\b(?:series of (?:interviews|portraits|episodes|documentaries)|interviews? (?:with|of)|print (?:the |our |my )?(?:magazine|newspaper)|news (?:coverage|reports)|independent journalism|interview\w*|reporting on|daily news|independent publishing|distribution|photographic essays?|behind the scenes|real.life|soundtrack|graduation film|filming|shooting|footage|cinematograph\w*|screenplay|film crew|film school|épisodes?|réalisation|ciné\w+|tourn\w+|repor\w+|photograph\w+|musicien\w*|séries?|capsule vidéo)\b",
    ),
    "theater_or_music": (
        r"\b(?:play|theatr\w*|ballet|show|quartet|recital|opera|opéra|comedy|troupe|festival|album|track|vinyl|ep|studio|concert|tour|music video|musical|disque|cd|ensemble|symphony)\b",
        r"\b(?:chorus|song\w*|choir|chamber (?:music|opera)|lyric\w*|wrote (?:and|the) (?:songs|music|lyrics)|concert\w*|musician\w*|recording stud\w+|recorded (?:live|in)|sound engineer|vinyl press\w*|touring (?:in|with|the)|musical (?:performance|workshop|theater|theatre)|jazz|opera|dance recital|dancers|ballet\w*|stage manager|lighting design|performing arts|venue\w*|choreograph\w*|rehears\w*|première représentation|chorale|musicien\w*|cassettes?|musiqu\w+|chansons?|opéra|répétition\w*|spectacle\w*|mise en scène|théâtr\w*)\b",
    ),
    "physical_food_or_venue": (
        r"\b(?:restaurant|café|cafe|bistro|bar|diner|bakery|brewery|food truck|taco truck|coffee|roastery|chocolate|sauce|ferment\w*|croissant|cuisine|pâtiss\w*|épicerie|crêperie|tea|pizza|vegan|cookies?|ice cream|tortilla|bread|pasta|beer|wine|olive oil|vineyard|torréfi\w*|infusions?|boulangerie|vin(?:s)?|vins?|brasserie|bières?)\b",
        r"\b(?:serve|serving|sell| selling|make\w*|baking|baker\w*|artisan\w*|cooking|delicious|opening|fresh produce|farmers market|tradition\w*|organic|home.made|beans?|roast\w*|ingredients|ferment\w*|pastries|breakfast|tasting|brewed|barrel\w*|bakery|recipe[s]?|menu|local\w*|sustainab\w*|roastery|gourmand\w*|produi\w+|dégust\w*|ouvr\w*|brass\w+|agric\w+|levain|farine|vinification|torréfi\w*|cacao|sans gluten|cuisin\w+|aliment\w+|ingrédients?|recettes?)\b",
    ),
    "apparel_or_cosmetics": (
        r"\b(?:t.shirts?|t.shirt\w*|hoodies?|raincoat|denim|socks?|boots?|shoes|sneakers?|cycling jersey|shorts|leggings|jackets?|scarves|sunglasses|perfume|hair care|makeup|shampoo|cologne|hoodies?|aprons?|sweatshirt|skincare|pyjama\w*|vêtements?|chaussett\w+|lunettes?|bijoux|parfum\w*|cosmétiqu\w*|savons?|maillots?|vestes?|baskets?|culott\w+|manteaux?)\b",
        r"\b(?:cotton|seasonal collection|organic cotton|tencel|merino|denim|hemp|sheep.s wool|polyester|recycled|fabric|fabrics|fabrication|stitched|sewing|handmade|hand.stitched|waterproof|vegan leather|leather|designed (?:in|to)|comfortable|fragrance|perfume|essential oils|natural ingredients|skin care|hair care|organic|eco.responsable|sain\w*|élég\w+|matières?|textil\w+|cuir|chanvre|coton|naturel\w*|fabriqu\w+|artisan\w+|efficac\w+)\b",
    ),
    "physical_hardware_or_shelter": (
        r"\b(?:bike|bicycle|bike lock|bicycle lock|camera|tripod|toothbrush|phone charger|battery charger|power bank|batteries|hearing aids?|headphones?|roof|roofing|water filter|air filter|air purifi\w+|water tank|cutting board|food container|composter|charger|enclosure|wheelchair|stroller|lamp|flashlight|drone|earbuds|microphone|bike pump|earphones|travel mug|pillow|sleep mask|clock|watchband|food wrap|charging cable|cooking pot|pressure cooker|mechanical keyboard|gourde|vélo|lampe|cuisine|casserole|réveil|peigne|rideau|aspirateur|éclairage|lunettes|chargeur|fauteuil roulant)\b",
        r"\b(?:usb|wi.fi|bluetooth|wireless|charging|battery|batteries|recharge\w*|portable|voltage|waterproof|durable|electric\w*|solar|motor\w*|stainless steel|solid aluminum|fittings|temperature|adjustable|ergonomic|foldabl\w*|built.in|sensor\w*|compact|mechanical|silicone|ergonom\w+|fabriqu\w+|électri\w+|moteur|soud\w+|universel|maniab\w+|métal|filt\w+|éclair\w+|lumineu\w+|recycl\w+|répar\w+)\b",
    ),
    "physical_shop_care_or_local_service": (
        r"\b(?:school|classroom|clinic|hospital|health center|food pantry|food bank|puits|orphelinat|community garden|community kitchen|children.s hospital|medical|animal shelter|veterinary|salon|librairie|association|maison|foyer|école|centre|clinique)\b",
        r"\b(?:new equipment|supplies for|repair\w*|facilities|renovat\w*|treatments?|medical expenses|surgery|food assistance|animal rescue|youth theatre|diet|access to clean water|student\w+|school supply|treatment|dons?|soins?|refuge[s]?|sans.abris?|humanitaire|fonds|aménag\w+|renov\w+|rénov\w*|protection animale|scolair\w*|scolaris\w*|associazione|socorro)\b",
    ),
    "primary_nonfiction_or_children_publishing": (
        r"\b(?:colouring book|coloring book|child(?:ren.s)? book|story ?book|activity book|photobook|photo book|memoir|autobiography|biography|cookbook|recipe book|poetry|non.fiction|picture book|children.s picture book|guidebook|memoirs|anthologie|livre|recueil|abécédaire|carnet|poèmes?)\b",
        r"\b(?:historical (?:photograph\w*|archive\w*|account\w*)|illustrat\w*|readers?|booksell\w*|page\w*|publish\w*|printing|written|learn\w*|handbound|hardback|binding|(?:of|about) my (?:childhood|life|life story|career|travels)|documenting|recipes?|limericks|true story|memoir\w*|nursery|print\w*|papier|éditions?|texte|illustr\w+|images?|histori\w+|récit\w*|planch\w*|paru|impress\w+)\b",
    ),
}
EXTRA_HOLD = re.compile(
    r"(?<!\w)(?:zine|one.shot|campaign setting|"
    r"dragon\w*|démon\w*|demons?|fantas\w*|vampire\w*|monsters?|zombies?|convention|quest\w*|"
    r"vol(?:ume)?[. ]+[0-9ivx]+|tome [0-9ivx]+|réimprim\w*|reprint\w*|anthology|fictional|"
    r"licensed|sequel|reboot|boxed|set of rules|edition of the|stretch goals?|wargam\w*|"
    r"software for games?|universe of|spin.off|fan.film)(?!\w)", re.I
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo",type=Path)
    parser.add_argument("checkpoint",type=Path)
    parser.add_argument("source",type=Path)
    parser.add_argument("--cohort",choices=["early","later","all"],default="all")
    args = parser.parse_args()
    _, reviewed = reconcile.replay(args.repo,args.checkpoint)
    holds = set()
    for path in (args.repo/reconcile.CROWDFUNDING).glob("*-crowdfunding-65/*-holds-*.ndjson"):
        for record in reconcile.read(path):
            identity, _ = reconcile.record_identity(record,path)
            holds.add(identity)
    rules = [(tag,re.compile(offer,re.I),re.compile(context,re.I))
             for tag,(offer,context) in FORMATS.items()]
    counts = Counter()
    read = gzip.open if args.source.suffix == ".gz" else open
    with read(args.source,"rt",encoding="utf-8") as file:
        for line in file:
            row = json.loads(line)
            identity,_ = reconcile.record_identity(row,args.source)
            early = row["launch_utc"][:4] <= "2018"
            if identity in reviewed or identity in holds or (args.cohort!="all" and early!=(args.cohort=="early")):
                continue
            title = unicodedata.normalize("NFKC",row["title"])
            pitch = unicodedata.normalize("NFKC",row["pitch"])
            if SCOPE_HOLD.search(title+" "+pitch) or EXTRA_HOLD.search(title+" "+pitch):
                continue
            matches = []
            for name,offer,context in rules:
                medium = offer.search(title)
                action = context.search(pitch)
                if medium is not None and action is not None and medium.group().casefold()!=action.group().casefold():
                    matches.append((name,medium.group(),action.group()))
            if len(matches)==1:
                name,medium,action = matches[0]
                print(json.dumps({**row,"rule":name,"title_phrase":medium,"preview_phrase":action,
                                  "status":"candidate"},ensure_ascii=False))
                counts[name]+=1
    print(json.dumps(dict(counts),ensure_ascii=False),file=sys.stderr)

if __name__ == "__main__":
    main()
