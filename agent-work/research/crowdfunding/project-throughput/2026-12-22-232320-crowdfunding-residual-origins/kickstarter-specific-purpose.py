"""Find fresh campaigns with an explicit creator offer and a corroborating detail."""
from collections import Counter, defaultdict
from importlib import import_module
import json
from pathlib import Path
import re
import sqlite3

root = Path(__file__).parent
base = import_module("2257_kickstarter_specific_pitch")
confirmed = set(json.loads((root / "r5-throughput-exact-known-for-next.json").read_text()))
queue = {row[1]: row for row in map(json.loads, (root / "r5-kickstarter-next-cache-keys.jsonl").open()) if row[1] not in confirmed}
research_guard = re.compile(
    r"\b(?:games?|gaming|hex\w*|maps?|ttrpg|rpg|rpgmaker|osr|miniatures?|"
    r"boardgame\w*|table[- ]?top|roll for|role[- ]?play\w*|"
    r"choose your own|adventure module|dungeon\w*|dungeons and dragons|"
    r"quest\w*|gamebook|worldbuilding|game master|campaign setting|"
    r"playing cards|cards? deck|game night|booster packs?|card sleeves?|" 
    r"figurines?|2d6|d20s?|dice|players?)\b", re.I
)
patterns = {
    "recorded_music_or_recital": (
        r"(?:record(?:ing)?|produc(?:e|ing)|releas(?:e|ing)|press(?:ing)?|mix(?:ing)?|master(?:ing)?|finish(?:ing)?|complet(?:e|ing))\s+(?:(?:the|my|our|a|an|this|his|her|their)\s+)(?:\w+[ -]){0,3}(?:albums?|records?|EPs?|vinyl LPs?|singles?)\b",
        r"\b(?:songs?|music|studio|musicians?|vinyl|recording|beats?|tracks?|CDs?|band|quartet|guitars?|piano|choir|vocalist|folk|classical|hip[- ]hop|indie rock)\b"),
    "described_film_production": (
        r"(?:direct(?:ing)?|complet(?:e|ing)|finish(?:ing)?|fund(?:ing)?|shoot(?:ing)?|film(?:ing)?|creat(?:e|ing)|produc(?:e|ing))\s+(?:(?:the|my|our|a|an|this|his|her|their)\s+)(?:\w+[ -]){0,4}(?:short film|feature film|documentary film|documentary|feature[- ]length film|animated short)\b",
        r"\b(?:footage|cast|camera|festival|cinematograph\w*|script|screening|edit\w*|crew|scen\w*|actors?|interviews?|director|post.production|film school|crew|soundtrack|protagonist)\b"),
    "small_food_business": (
        r"(?:open(?:ing)?|upgrad(?:e|ing)|launch(?:ing)?|build(?:ing)?|purchas(?:e|ing)|start(?:ing)?|expand(?:ing)?)\s+(?:(?:the|my|our|a|an|this|his|her|their)\s+)(?:\w+[ -]){0,4}(?:food truck|restaurant|bakery|coffee shop|cafe|caf[eé]|food cart|brewery|tap room|commercial kitchen|ice cream shop)\b",
        r"\b(?:eat|delicious|pastry|bake\w*|chef|oven|roast\w*|espresso|brewing|beer|cooking|fresh produce|organic|cuisin\w*|dishes|ingredients?|lunch|vegan|menus?|sandwiches|customer\w*)\b"),
    "named_narrative_or_cookbook": (
        r"(?:self[- ]publish(?:ing)?|publish(?:ing)?|print(?:ing)?|releas(?:e|ing)|complet(?:e|ing)|finish(?:ing)?|fund(?:ing)?)\s+(?:(?:the|my|our|a|an|this|his|her|their)\s+)(?:[\w][\w'’-]*[ -]){0,4}(?:cookbook|poetry collection|collection of poems|book of poems|photobook|book of photographs|photo book|children['’]s picture book|memoir)\b",
        r"\b(?:recipes?|meals?|kitchen|river|photos?|color pages?|children|parent\w*|rhymes?|growing up|verse|childhood|travel\w*|family|life story|poetry|memories|illustrat\w*|paperback|prints?|hardcover|edition|printer)\b"),
    "physical_space_for_specific_use": (
        r"(?:restor(?:e|ing)|build(?:ing)?|renovat(?:e|ing)|equip(?:ping)?|open(?:ing)?|construct(?:ing)?)\s+(?:(?:the|my|our|a|an|this|his|her|their)\s+)(?:\w+[ -]){0,4}(?:community garden|community kitchen|animal shelter|yoga studio|recording studio|greenhouse|school garden|makerspace|film studio|photography studio)\b",
        r"\b(?:funds|neighbo\w*|playground|pet\w*|local|plant\w*|water|grow\w*|studio time|teachers?|childr\w*|lighting|microphone|engineer|classes|wood|community|garden beds|shelter|students?|church|home for|classes)\b"),
}
compiled = {kind: (re.compile(r"\b"+a, re.I), re.compile(b, re.I)) for kind,(a,b) in patterns.items()}
rows = defaultdict(list)
for filename in ("1621-creator-cache.sqlite","171944-bitmorse-source.sqlite"):
    with sqlite3.connect(root / filename) as db:
        for record in db.execute("select * from archives"):
            if record[0] in queue:
                rows[record[0]].append(record)
accepted = []
for nid, versions in rows.items():
    selected = queue[nid]
    matching = [r for r in versions if (r[7],r[8],r[9]) == (selected[2],selected[3],selected[4])]
    if not matching or any(research_guard.search((r[1] or "")+" "+(r[6] or "")) or
                           base.scope_guard.search((r[1] or "")+" "+(r[6] or "")) for r in versions):
        continue
    nid,title,dt,category,outcome,route,pitch,source,line,member,identity,group = matching[0]
    pitch = " ".join(pitch.split())
    if len(pitch) < 70 or re.search(r"\b(?:based on the|adaptat\w*|inspired by the|spin-off)\b", title+" "+pitch, re.I):
        continue
    for kind,(offer, detail) in compiled.items():
        match = offer.search(pitch)
        if not match:
            continue
        detail_match = detail.search(pitch[:match.start()]+" "+pitch[match.end():])
        if not detail_match:
            continue
        accepted.append({"platform":"Kickstarter","native_id":nid,"launch_year":int(dt[:4]),"launch_utc":dt,"title":title,"pitch":pitch,
                         "canonical_url":route,"outcome_as_reported":outcome,"source_category":category,"source_url":source,
                         "source_locator":{"file_or_archive_member":member,"physical_line":line,"archive_group":group,"identity_source":identity},
                         "rule_id":kind,"terms":[match.group(),detail_match.group()]})
        break
accepted.sort(key=lambda r:(r["launch_year"]>2018,r["rule_id"],r["launch_year"],r["native_id"]))
(root/"r5-purpose-candidates.json").write_text(json.dumps(accepted,ensure_ascii=False))
print(len(accepted), Counter(r["rule_id"] for r in accepted),Counter(r["launch_year"]>2018 for r in accepted))
