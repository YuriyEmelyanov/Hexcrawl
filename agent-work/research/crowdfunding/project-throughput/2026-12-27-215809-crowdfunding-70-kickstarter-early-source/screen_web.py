"""Use archived pitch evidence and the existing Kickstarter screen; retain promising holds."""
from collections import Counter
import json
from pathlib import Path
import random
import re
import sys

legacy_path, source, output, holds, qa = map(Path, sys.argv[1:6])
sys.path[:0] = [str(legacy_path / "berkeley-v2-more"), str(legacy_path / "berkeley-v2")]

from review import AMBIGUOUS, PROTECT, REJECT, TO_STRONG, CONTEXT, classify, tidy
from extended import FAMILIES, RG, VID, VID_GAME, BOOK, evaluate

repeat = re.compile(
    r"(?i)\b(?:relaunch\w*|resubmit\w*|retry|back on kickstarter|"
    r"reprint\w*|new edition|second edition|previous campaign|"
    r"stretch goals?|storewide|bundle of games)\b"
)
delivery = re.compile(
    r"(?i)\b(?:creat\w*|produc\w*|record\w*|shoot\w*|film\w*|"
    r"writ\w*|publish\w*|print\w*|design\w*|build\w*|mak\w*|"
    r"launch\w*|open\w*|debut|establish\w*|workshop|manufactur\w*|"
    r"develop\w*|financ\w*|fund\w*|install\w*|perform\w*|"
    r"renovat\w*|showcas\w*|support\w*|bring|exhibit\w*|first|our|my)\b"
)
scoped = re.compile(r"(?i)\b(?:hexcrawl\w*|hex[\s-]*(?:crawl\w*|grid\w*|map\w*|agon\w*)|point[\s-]*crawl\w*|west[\s-]*march\w*|regional maps?|hexplor\w*|wilderness exploration|overland travel)\b")
action_more = re.compile(r"(?i)\b(?:novela|livre|buch|projeto|album|disco|dokumentarfilm|cortometraje|courts?.métrages?|documentaire|película|poesía|design|studio|music|theatre|puppetry|chef|pottery|cinema)\b")
separate_risk = re.compile(
    r"(?i)\b(?:campaign setting|sourcebooks?|regional setting|"
    r"game masters?|storyteller system|dungeon|sandbox|cartograph\w*|"
    r"old.school renaissance|zine|mapmaking|tabletop|gameplay|"
    r"non.?player characters?|print.and.play|adventure module)\b"
)
def review(row):
    title, pitch = tidy(row["title"]), tidy(row["pitch"])
    body = f"{title} {pitch}"
    group = row["category"].split("/")[0]
    if repeat.search(body):
        return None
    outcome = classify((
        row["native_id"], int(row["launch_utc"][:4]), title, pitch,
        row["category"], row["canonical_url"], row["state"],
    ), {})
    evidence = None
    exp = REJECT.get(group)
    family = FAMILIES.get(group)
    if outcome.startswith("E:") and exp and delivery.search(body):
        evidence = exp.search(pitch)
    if evidence is None and not (AMBIGUOUS.search(body) or separate_risk.search(body) or RG.search(body)):
        second = evaluate(title, pitch, row["category"], row["canonical_url"])
        if second and delivery.search(body):
            if second == "X:express-book":
                evidence = BOOK.search(pitch)
            elif family and second == "X:" + family[0]:
                evidence = family[1].search(pitch) or (exp.search(pitch) if exp else None)
            if evidence:
                outcome = second
    if evidence:
        return outcome, evidence.group()
    if (outcome == "D" or row["category"] in ("games/video games", "games/video-games")) and not separate_risk.search(body):
        marker = VID.search(pitch)
        explicit_format = VID_GAME.search(pitch) or VID_GAME.search(title)
        if marker and explicit_format and not RG.search(body):
            return "X:explicit-digital-game", marker.group()
    return None

sample = {}
counts = Counter()
candidate_types = Counter()
rng = random.Random(20261227)
with source.open(encoding="utf-8") as f, output.open("w", encoding="utf-8") as decisions, holds.open("w", encoding="utf-8") as pending:
    for line in f:
        row = json.loads(line)
        title, pitch = row["title"], row["pitch"]
        if checked := review(row):
            rule, phrase = checked
            row.update(status="excluded_explicit_non_target_offer", rule=rule, evidence_phrase=phrase)
            print(json.dumps(row, ensure_ascii=False), file=decisions)
            counts[rule] += 1
            keep = sample.setdefault(rule, [])
            if len(keep) < 6:
                keep.append(row)
            else:
                position = rng.randrange(counts[rule])
                if position < len(keep):
                    keep[position] = row
            continue
        if signal := scoped.search(f"{title} {pitch}"):
            row.update(status="withheld", reason="Regional-play or hex term requires a primary product check.", evidence_phrase=signal.group())
            print(json.dumps(row, ensure_ascii=False), file=pending)
            candidate_types[signal.group().casefold()] += 1
qa.write_text(json.dumps({"rules": counts,"target_candidate_terms":candidate_types,"sample":sample},ensure_ascii=False,indent=2)+"\n")
