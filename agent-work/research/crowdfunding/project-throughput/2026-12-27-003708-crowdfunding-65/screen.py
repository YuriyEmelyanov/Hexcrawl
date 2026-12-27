"""Credit original creator offers with direct evidence outside role-playing."""
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
import reconcile

root, before, input_file, output_dir = map(Path, sys.argv[1:5])
_, accepted = reconcile.replay(root, before)
guard = {native for platform, native in accepted if platform == "Kickstarter"}
coverage = root / reconcile.CROWDFUNDING
old_guard = coverage / "2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
for part in reconcile.read(old_guard)["parts"]:
    guard.update(int(native) for native in reconcile.read(root / part["ref"]).get("Kickstarter", [])
                 if str(native).isdigit())
for file in sorted(coverage.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson")):
    guard.update(int(row["native_id"]) for row in reconcile.read(file))
rules = {
    "Recorded music release": r"(?:record(?:ing)?|releas(?:e|ing)|produc(?:e|ing)|fund(?:ing)?|finish(?:ing)?) (?:my |our |the |a |his |her )?(?:first |second |debut |next |new |first ever )?(?:full.length )?(?:album|ep|studio album|single|music video|christmas album)",
    "Concert or music video": r"(?:music video|concert series|concert tour|album release party|vinyl pressing|vinyl release|orchestral recording|new single by|first solo album|instrumental album|single release|music single|album recording|debut album|debut ep|music festival|jazz festival|rock festival|hip hop album|folk album|studio album)",
    "Film or television production": r"(?:short film|feature film|independent film|indie film|documentary film|documentary series|animated short|student film|thesis film|film festival|television pilot|documentary project|film documentary|feature length documentary|documentary about|documentary on|web series following|webseries about|film about|film following|series pilot about|pilot episode of a tv)",
    "Theatrical production": r"(?:theater production|theatre production|stage production|dance performance|dance festival|one.woman show|one.man show|theater festival|theatre festival|ballet production|puppet show|stage play|comedy show|stand.up comedy|one.act play|off.broadway show)",
    "Ordinary food or drink enterprise": r"(?:food truck|coffee shop|tea shop|coffee roaster|craft brewery|microbrewery|tap room|burger shop|pizza shop|mobile bakery|small bakery|cookie company|wine bar|chocolate shop|food trailer|pop.up restaurant|ice cream (?:shop|truck|parlor)|specialty coffee|vegan bakery|bottled kombucha|hot sauce company)",
    "Book with an explicit documentary or educational purpose": r"(?:children.s picture book|cookbook|recipe book|photography book|coffee.table book|poetry collection|collection of poems|book of poems|poetry book|memoir about|my memoir|my autobiography|autobiographical book|book of recipes|educational picture book|picture book about|graphic memoir|a children.s book about|a novel about|advice book|nonfiction book|how.to book|a novel following|a novel set in|biography of|true story of my|anthology of poetry|book of poetry|daily devotional|artist.s monograph)",
    "Named apparel or home product": r"(?:running shoes|bicycle trailer|leather wallets?|baby clothes|clothing line|apparel line|swimwear line|wedding dresses|handmade jewelry|screen.printed t.shirts?|waterproof jackets?|denim jeans|fishing lures?|fishing rods?|makeup brushes|leather bags?|cotton shirts?|menstrual cups?|phone cases?|camera bags?|laptop stands?|leather belts?|standing desk|computer stand|standing lamp|solar lamp|portable speaker|electric scooter|electric bike|bike helmet|cyclist helmet|handcrafted pen|refillable pen|fountain pen|soap bars?|natural soap|handmade soap|coffee mug|wine glass|shoe rack|wine rack|phone mount|camera mount|phone holder|tablet holder|kitchen knife|chef.s knife|running socks|compression socks|yoga pants|yoga mats?|smart watch|replacement strap|ski goggles|postcard set|baby blanket|portable charger|phone charger|bed sheets|cutting boards?|dog collars?)",
    "Named community arts or humanitarian purpose": r"(?:community garden|community food bank|dog rescue|animal shelter|homeless shelter|animal sanctuary|water wells?|clean water project|photo exhibition|photography exhibition|art exhibition|solo exhibition|art gallery|public mural|community mural|ceramic sculptures?|school supplies|school library|scholarship fund|mobile health clinic|community farm|food pantry|homeless outreach|urban garden|pet adoption|cat cafe|dog training|art studio rental|studio space for artists|neighborhood cleanup|school field trip|bicycle repair|pottery studio)",
}
campaign = re.compile(r"\b(?:fund\w*|launch\w*|help\w*|build\w*|bring\w*|rais\w*|support\w*|creat\w*|produ\w*|start\w*|open\w*|mak\w*|design\w*|new|first|publish\w*|record\w*|present\w*|shop|stor\w+|premiere|commercial|read\w*|written|book|print\w*|craft\w*|handmade|manufactur\w*|develop\w*|product\w*|screen\w*|document\w*|album|music|episode|buyers?|retail|perform\w*|releas\w*|edition|transform\w*|exhib\w*)\b", re.I)
conflicts = re.compile(r"\b(?:rpg\w*|dungeons?|donjons?|hex\w*|fantasy|fan.ta.sy|sci.fi|role\W*play\w*|table\W*top|d20|dnd|d&d|jdr|dice|card game|board game|game\w*|gaming|maps?|sandbox|quests?|campaign setting|expansion|miniatures?|wargam\w*|relaunch\w*|second (?:try|attempt|chance|run|campaign)|retry|reboot|reprint|re.iss[u]?e|part [12]|vol(?:ume)?\.? [12]|bundle|sequel|previous project|patreon|zine|terrain|choose your own|adventure book|interactive|fantastique|jeu de r[oô]le|rulebook|deck)\b", re.I)
rules = [(name, re.compile(r"\b"+rule+r"\b", re.I)) for name, rule in rules.items()]
counts = Counter()
with gzip.open(input_file,"rt") as source, (output_dir/"kickstarter-bulk-decisions.ndjson").open("w") as out:
    for line in source:
        row=json.loads(line)
        title,pitch=row["title"],row["pitch"]
        if row["native_id"] in guard:
            continue
        counts["new_archive_rows"] += 1
        joined=title+" "+pitch+" "+row["profile_name"]+" "+row["profile_blurb"]
        if not title or len(pitch.split())<6 or conflicts.search(joined):
            continue
        for reason,rule in rules:
            match=rule.search(pitch)
            if match:
                supporting=campaign.search(title+" "+pitch[:match.start()]+" "+pitch[match.end():])
            else:
                match=rule.search(title)
                supporting=campaign.search(pitch)
            if not (match and supporting):
                continue
            row={k:row[k] for k in ("platform","native_id","launch_utc","canonical_url","archive_member","source_csv_line","title","pitch")}
            row.update(status="excluded_explicit_non_target_offer",rule=reason,evidence_phrase=match.group())
            print(json.dumps(row,ensure_ascii=False),file=out)
            counts[reason] += 1
            counts["early" if row["launch_utc"][:4]<="2018" else "later"] += 1
            break
print(json.dumps(counts,indent=2))
