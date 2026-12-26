"""Conservative explicit offer rules for the stocked native project records."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import unicodedata

import reconcile

HOLD = re.compile(
    r"(?<!\w)(?:rpg\w*|ttrpg\w*|role.?play\w*|jdr|dnd|d&d|d20|dm(?:ing)?|"
    r"table.?top|wargam\w*|gaming|games?|jeux?|joueurs?|spieler\w*|juegos?|dice|dados|"
    r"hex\w*|maps?|mapping|cartograph\w*|atlas|cards?|cartes?|decks?|miniatures?|"
    r"figurines?|dungeons?|donjons?|dragons?|fantas\w*|quests?|worldbuild\w*|"
    r"rule\w*|règles|scenarios?|scénarios?|campaign settings?|sandbox|zines?|"
    r"stretch goals?|add.ons?|expansions?|supplements?|bundles?|accessor\w* for games?|"
    r"companion (?:book|app)|cross.over|franchise|books? and|includes? a book|"
    r"relaunch\w*|re.launch\w*|rerun|retry|reboot|resubmit\w*|second attempt|"
    r"cancelled|canceled|doublon|relanc\w*|previous campaign|updated campaign)(?!\w)", re.I
)
RULES = {
    "KS-01 funded recording or music release": (
        r"\b(?:fund\w*|financ\w*|record\w*|releas\w*|produc\w*|press\w*|master\w*|mix\w*|finish\w*|pre.?order\w*) (?:and (?:record|mix|press|finish|release|master) )?(?:(?:a|an|the|our|my|their|his|her|this|brand|first|new|latest|debut|second|third|fourth|full.length|solo|studio|music|jazz|rock|acoustic|gospel|christmas|original|vinyl|independent|concept|live|five.track|6.track|electronic) ){1,7}(?:e\.?p\.?|(?:music |studio )?album|vinyl records?|music video)\b",
        r"\b(?:songs?|artist|music\w*|record\w*|band|audio|album|vinyl|EP|concert|studio|tracks?|rock|jazz|gospel|punk|piano)\b",
    ),
    "KS-02 explicit screen production": (
        r"\b(?:(?:our|my|the|a|an|this|student|independent|animated|fantasy|action|experimental|sci.fi|dramatic|comedy|thesis|graduation|horror|short|feature.length|narrative){1,2} )?(?:short film|feature film|independent film|thesis film|animated short|student film|documentary film|video documentary|web series)\b",
        r"\b(?:cast|crew|filmmak\w*|film\w*|shoot\w*|director|cinematograph\w*|screening|movie|actress|post.production|documentary|episode|premiere|film festival|animated)\b",
    ),
    "KS-03 explicit clothing or bags": (
        r"\b(?:100 ?% (?:certified |organic |recycled )?(?:cotton|linen|wool|silk|hemp|leather)|all.natural cotton|full.grain leather|hand.stitched leather|merino wool|vegetable.tanned leather|printed on (?:soft|premium|organic|100 ?%)|ethically sourced (?:organic cotton|merino wool))\b",
        r"\b(?:t.shirts?|polo shirts?|sweatshirts?|tank tops?|hoodies?|leather jackets?|wallets?|handbags?|briefcases?|belts?|backpacks?|swimwear|underwear|socks|ties|boot[s]?)\b",
    ),
    "KS-04 explicit food or premises": (
        r"\b(?:open\w*|launch\w*|start\w*|build\w*|renovat\w*|expand\w*|convert\w*|locate\w*) (?:(?:our|a|an|the|my|his|new|first|own|very|local|neighborhood|independent|organic|mobile|artisan|artisan\w*|vegan|small|community|commercial|brick.and.mortar|second) ){1,8}(?:food trucks?|coffee shop|sandwich shop|bakery|brewery|microbrewery|brewpub|pizzeria|ice cream (?:shop|parlou?r)|barber shop|hair salon|specialty grocer|restaurant)\b",
        r"\b(?:kitchen|truck|bak\w*|coffee|shop|chef|brew\w*|cafe|café|food|salon|pizza|barbers?|restaurant|lunch)\b",
    ),
    "KS-05 explicit cooking or personal publication": (
        r"\b(?:(?:print\w*|publish\w*|releas\w*|write|writing|pre.?order\w*|edit\w*) (?:(?:a|our|my|the|this|new|first|family|own|original|illustrated|children.s|personal|debut|hardcover) ){1,6}(?:memoir|autobiography|cookbook|cook book|poetry collection|photography book|recipe book|book of poems)|(?:cookbook|cook book|recipe book) (?:with|of|featuring|contains|containing) [\w-]+(?: [\w-]+){0,4} recipes)\b",
        r"\b(?:recip\w*|cook\w*|memoir|autobiograph\w*|poems?|poetry|photograph\w*|life story|true story|family|kindle|hardcover)\b",
    ),
    "UL-01 production or release of recorded music": (
        r"\b(?:enregistrement|enregistrer|financement|financer|fabrication|fabricar|pressage|fabrication et distribution|réalisation|réaliser|production|produire|sortie|sortir|précommander) (?:de |d['’]|du |des )?(?:(?:(?:notre|leur|mon|son|un|le|nouvel|nouveau|premier|deuxième|second|nouvelle|1er|1ère|2e) )|d['’]){1,5}(?:album|ep|cd|single|clip|disque)(?![\w-])",
        r"\b(?:musique|musical\w*|musiciens?|chansons?|clips?|enregistr\w*|album|studio|rock|jazz|groupe|concert|vinyle|disque)\b",
    ),
    "UL-02 explicit screen production": (
        r"\b(?:(?:notre|mon|un|le|ce|nouveau|premier) (?:premier |nouveau )?court.métrage|film (?:documentaire|d['’]animation|de fin d['’]études|de fiction)|documentaire (?:sur|consacré à|qui raconte) [\w-]+)\b",
        r"\b(?:film\w*|cinéma|tournage|documentaire|réalisateur|série|montage|projection|cadrage|vidéo|court.métrage)\b",
    ),
    "UL-03 explicit beneficiary or venue": (
        r"\b(?:ouvrir|ouverture|reprise|aménagement|rénovation|réhabilitation|rénover|construire|construction|équipement|création) (?:de |du |d['’])?(?:(?:un[e]?|notre|leur|mon|le|la|premier|première|nouveau|nouvelle) |[ld]['’]){1,5}(?:boulangerie|pâtisserie|crêperie|restaurant|épicerie|brasserie|food.truck|salon de thé|salon de coiffure|centre de santé|crèche|dispensaire|école primaire|école maternelle|salle de classe)\b",
        r"\b(?:boulangerie|école|épicerie|restaurant|pâtisserie|crêperie|crèche|cuisine|travaux|local|santé|coiffure|brasserie|thé|dispensaire)\b",
    ),
}
RULES.update({
    "KS-06 independent musical formats": (
        r"\b(?:our|my|their|his|her|this|the band's|the artist's) (?:first |new |latest |second |third |debut |next |full.length |studio |live |solo |acoustic |jazz |independent |original |[0-9]+.track ){1,5}(?:album|ep|cd|single|record|music video)\b",
        r"\b(?:songs?|music\w*|record\w*|band|audio|album|vinyl|EP|concert|studio|tracks?|rock|jazz|gospel|punk|piano|orchestra|CD|singer|producer)\b",
    ),
    "KS-07 appliance or automotive accessory": (
        r"\b(?:browse|introduc\w*|present\w*|develop\w*|built|build\w*|designed|invented|made|created|mak\w*|first|better|improved|ultimate|compact|portable|prototype|rechargeable|ergonomic|adjustable|motorized|aluminum|electric|industrial|foldable|washable)\b",
        r"\b(?:bike racks?|trailer hitches?|cup holders?|phone holders?|wine glasses?|cycling shoes|bicycle frames?|bike pedals?|knife sharpeners?|bread makers?|coffee makers?|coffee grinders?|blenders?|pizza ovens?|frying pans?|pressure cookers?|coffee filter|bread knives|shower heads?|hair dryers?|vacuum cleaners?|kitchen scales?|water filters?|air compressors?|bike lights?|vehicle batteries|smartphone chargers?|battery chargers?|iphone cases?|cell phone cases?|seat belts?|brake lights?|camping chairs?|camping hammocks?|toilet seats?|cat litter|litter box|dog leashes?|pet beds?|dog collars?|heating pads?|bath towels?|soap dispensers?|pillowcases?)\b",
    ),
    "KS-08 narrative screen offer with named medium": (
        r"\b(?:documentary about|documentary follow\w*|documentary explor\w*|feature.length documentary|feature length documentary|a film about|this film follow\w*|film tell\w* the story|short doc\b|(?:documentary|film) takes (?:us|you) (?:inside|on a journey))\b",
        r"\b(?:film|crew|director|camera|feature|documentary|producer|shoot|interviews?|screening|cinema|video|videographer|production|footage|travel|journey|following|explore|stories|life|documenting|portrait)\b",
    ),
    "KS-09 album or live media technical distribution": (
        r"\b(?:vinyl release|vinyl pressing|limited.edition vinyl|vinyl album|double vinyl|vinyl reissue|CD replication|7.inch single|cassette release|on 180g vinyl|on 12.inch vinyl|on 7.inch vinyl|recording studio time|studio recording|CD production|studio album)\b",
        r"\b(?:songs?|music\w*|record\w*|band|audio|album|vinyl|EP|concert|studio|tracks?|rock|jazz|gospel|punk|piano|orchestra|CD|singer|producer)\b",
    ),
    "KS-10 targeted public or in-person service": (
        r"\b(?:high school robotics team|community radio station|public access television|solar power to (?:the|a) (?:school|village)|donate\w* (?:toys|food|clothes|water|coats|school supplies|medical supplies)|street dog rescue|spay and neuter|disaster relief for|food bank|community center (?:for|in) |(?:a|the|our) local farmers market|new exhibition space|gallery space for|theatre production of|theater production of|(?:a|our|the) dance performance|premiere at the film festival)\b",
        r"\b(?:fund\w*|donat\w*|support\w*|raise|present\w*|help\w*|buy|build\w*|underwrit\w*|performance|grant|community|charit\w*|street|public|volunteer\w*)\b",
    ),
    "UL-04 documented live or recorded programme": (
        r"\b(?:festival de (?:jazz|musique|danse|théâtre|cinéma|photographie)|tournée en (?:France|Europe|Italie|Allemagne|Espagne)|théâtre au festival|concert de (?:jazz|rock|musique|soutien)|nouvel album|premier album|premier court.métrage|première fiction sonore|exposition photo|récital de piano)\b",
        r"\b(?:artistes?|salle|scène|album|spectacle|public|jouer|concert|musique|piano|chansons?|clips?|enregistr\w*|studio|rock|jazz|groupe|cinéma|film|tournage|documentaire|réalisation|projection|montage|photograph\w*)\b",
    ),
    "UL-05 explicit culinary or manufactured object": (
        r"\b(?:pâtisseries artisanales|pâtes au levain|café de spécialité|bière artisanale|pain au levain|confitures artisanales|savon[s]? saponifié[s]?|vin de (?:Bordeaux|Loire)|bouteille en inox|produits de beauté|rouge à lèvres|écharpes en (?:soie|laine)|confection de vêtements|chaussures en cuir|robe en (?:lin|coton|soie)|sacs en cuir|couches lavables|vêtements de sport|vélo électrique|sacoches de vélo|baume à lèvres)\b",
        r"\b(?:produi\w*|fabr\w*|confect\w*|précommand\w*|local\w*|lanc\w*|artisana\w*|goût|prépar\w*|naturel\w*|magasin|épicerie|créer|créa\w*|collect\w*|boutique|livraison|made in|100%)\b",
    ),
})
RULES = {label: (re.compile(offer, re.I), re.compile(topic, re.I)) for label, (offer, topic) in RULES.items()}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("before", type=Path)
    parser.add_argument("kickstarter", type=Path)
    parser.add_argument("ulule", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    _, accepted = reconcile.replay(args.repo, args.before)
    root = args.repo / reconcile.CROWDFUNDING
    guard_ref = root / "2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
    guarded_ks = set()
    for part in reconcile.read(guard_ref)["parts"]:
        guarded_ks.update(int(native) for native in reconcile.read(args.repo / part["ref"]).get("Kickstarter", [])
                          if str(native).isdigit())
    for file in sorted(root.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson")):
        guarded_ks.update(int(row["native_id"]) for row in reconcile.read(file))
    counts = Counter()
    for path, prefix, reader in [(args.kickstarter, "KS", gzip.open), (args.ulule, "UL", open)]:
        with reader(path, "rt", encoding="utf-8") as file, (args.out / (prefix+"-provisional.ndjson")).open("w") as out:
            for line in file:
                row = json.loads(line)
                key = row["platform"], int(row["native_id"])
                if key in accepted or prefix == "KS" and key[1] in guarded_ks:
                    continue
                title, pitch = (unicodedata.normalize("NFC", row[k]) for k in ("title", "pitch"))
                if not title or not pitch or HOLD.search(title+" "+pitch):
                    continue
                for label, (offer, topic) in RULES.items():
                    if not label.startswith(prefix):
                        continue
                    m = offer.search(pitch)
                    adjunct = (pitch[:m.start()]+pitch[m.end():]) if m else ""
                    if m and topic.search(title+" "+adjunct):
                        row.update(status="excluded_explicit_non_target_offer",rule=label,offer_locator=m.group())
                        counts[label] += 1
                        print(json.dumps(row, ensure_ascii=True),file=out)
                        break
    print(json.dumps(counts,indent=2))

if __name__ == "__main__":
    main()
