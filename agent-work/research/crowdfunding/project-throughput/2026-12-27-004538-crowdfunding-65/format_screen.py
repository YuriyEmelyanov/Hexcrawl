"""Credit explicit non-target format in the creator text with concordant listing category."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
import reconcile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("repo", type=Path)
parser.add_argument("before", type=Path)
parser.add_argument("input", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--exclude", type=Path, action="append", default=[])
args = parser.parse_args()
_, accepted = reconcile.replay(args.repo, args.before)
protected = {native for platform, native in accepted if platform == "Kickstarter"}
coverage = args.repo / reconcile.CROWDFUNDING
historic = coverage / "2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
for part in reconcile.read(historic)["parts"]:
    protected.update(int(native) for native in reconcile.read(args.repo / part["ref"]).get("Kickstarter", [])
                     if str(native).isdigit())
for file in sorted(coverage.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson")) + args.exclude:
    protected.update(int(row["native_id"]) for row in reconcile.read(file))

terms = {
    "Documentary": r"documentary|docu.series|docufilm",
    "Shorts": r"(?:short|student|graduate|thesis|graduation|horror|comedy) film",
    "Webseries": r"web series|webseries|web comedy|webisodes?",
    "Children's Books": r"children'?s book|picture book|children'?s storybook|read.aloud|bedtime (?:story|stories)|illustrated (?:children'?s )?book|board book|abc book|coloring book|colouring book",
    "Comic Books": r"comic book|comic series|comics anthology|illustrated comic|graphic novel|webcomic|manga series|comic strip",
    "Graphic Novels": r"graphic novel|graphic memoir|graphic autobiography|comic book|webcomic",
    "Radio & Podcasts": r"podcast|radio (?:show|series|program)",
    "Photography": r"photographic (?:series|project|exhibition|prints)|photography (?:exhibition|project|prints)|photo book|photobook|photographic book|photo exhibition|photoshoot|portrait session",
    "Nonfiction": r"cookbook|memoir|autobiography|business book|recipe book|biography|how.to guide|self.help book|self.improvement book|diet book|travel memoir",
    "Music": r"(?:our|my|their|his|her) (?:first |second |third |fourth |debut |next |new )?(?:full.length )?(?:album|ep|cd|music video)|(?:debut|contemporary|solo) (?:ep|album)|(?:musical|concert|touring) debut|studio time|symphony orchestra|music festival",
    "Short film": r"(?:short|student|independent|graduate|thesis|graduation|horror|comedy) film",
    "Film & Video": r"documentary|feature film|films? (?:by|about|following|directed)|student films?|video documentary|webseries|web series|television pilot|short film|nonfiction film|documentary|film festival|animated series",
    "Theater": r"on stage|stage play|theatre production|theater production|stage production|live performance|comedy show|off.broadway|theater company|theatre company|one.man show|one.woman show|a musical (?:based |about |comedy)|(?:one|two).act play",
    "Dance": r"dance company|dancers? in performance|dance festival|dance performance|dance studio|choreograph\w+",
    "Fashion": r"t.shirts?|hoodies?|swimwear|fashion collection|clothing line|apparel brand|jewellery|jewelry|skin care|skincare|womenswear|menswear|leather wallet|bridal (?:collection|gown)|sustainable fashion|fashion show|handbags?",
    "Food": r"coffee shop|tea shop|coffee beans|specialty coffee|roasted coffee|craft beer|craft brewery|microbrewery|taproom|food truck|ice cream (?:shop|truck|parlor|cafe)|pizza restaurant|pizza truck|vegan (?:cakes|bakery|cookies)|artisan bread|organic hot sauce|vegan sauce|salad dressing|chocolate truffles|gluten.free bakery|cupcake (?:shop|business)|food business|neighborhood cafe|neighbourhood cafe|new restaurant|community kitchen|community food|commercial kitchen|beer (?:bar|brewer\w*)|honey bees|homebrew\w*",
    "Art": r"gallery (?:exhibition|show|opening)|solo (?:exhibition|show) at|solo exhibition|art exhibition|artist residency|art residency|art gallery|public mural|community mural|art workshop|fine art (?:prints|photography)|oil painting|sculpture park|ceramic sculptures?",
}

scope = re.compile(r"\b(?:rpg\w*|dungeons?|donjons?|hex\w*|role\W*play\w*|table\W*top|d20|dnd|d&d|jdr|dice|card game|board game|game\w*|gaming|maps?|sandbox|quests?|campaign setting|expansion|miniatures?|wargam\w*|fantas(?:y|tique)|terrain|adventure module|adventure game|campaign sourcebook|choose your own|adventure book|interactive|scenarios?|rulebook|deck|mapmaking|vtt|print.and.play)\b", re.I)
repeats = re.compile(r"\b(?:relaunch\w*|(?:second|2nd|third|3rd) (?:try|attempt|chance|run|campaign|launch|edition)|retry|reboot|reprint|re.iss[u]?e|part (?:[0-9]+|ii|iii)|vol(?:ume)?\.? (?:[0-9]+|ii|iii)|version [2-9]|new edition|new version|bundle|sequel|previous project|another chance|last time|re.visited|complete series|returns|(?:season|episode) [2-9]|take two|returning to kickstarter)\b", re.I)
other = re.compile(r"\b(?:fund\w*|rais\w*|creat\w*|develop\w*|mak\w*|produc\w*|record\w*|direct\w*|open\w*|introduc\w*|finish\w*|present\w*|show\w*|exhibit\w*|launch\w*|publish\w*|releas\w*|design\w*|manufactur\w*|writ\w*|stage\w*|cast|buy\w*|supply\w*|sell\w*|for sale|screen\w*|premiere|filming|film\w*|bake\w*|serv\w*|first|our|my|commission\w*|limited print|production|one of a kind|help|a story (?:of|about))\b", re.I)
terms = {key: re.compile(r"\b(?:"+pattern+r")\b",re.I) for key,pattern in terms.items()}
counts = Counter()
with gzip.open(args.input,"rt") as source, args.output.open("w") as out:
    for line in source:
        row = json.loads(line)
        title, pitch = row["title"], row["pitch"]
        if row["native_id"] in protected or not title or len(pitch.split())<6:
            continue
        joined = title+" "+pitch+" "+row["profile_name"]+" "+row["profile_blurb"]
        if scope.search(joined) or repeats.search(joined):
            continue
        for category in (row["subcategory"], row["category"]):
            if category not in terms:
                continue
            match = terms[category].search(pitch)
            corroboration = other.search(title + " "+pitch[:match.start()]+" "+pitch[match.end():]) if match else None
            if not corroboration:
                match = terms[category].search(title)
                corroboration = other.search(pitch) if match else None
            if not (match and corroboration):
                continue
            row.update(status="excluded_explicit_non_target_offer",
                       rule="Creator explicitly identifies non-target offer format consistent with campaign category",
                       format_category=category, evidence_phrase=match.group(), action_phrase=corroboration.group())
            print(json.dumps(row,ensure_ascii=False),file=out)
            counts[category] += 1
            break
print(json.dumps(counts,ensure_ascii=False,indent=2))
