"""Resolve a standalone digital game from a named executable platform and the creator's own interface mechanic."""
from collections import Counter
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import re
import sys

from reconcile import replay

EXE = re.compile(r"\b(?:windows(?: [7-9]| 1[01])?|steam(?: deck| greenlight)?|linux|"
                 r"mac os(?: x)?|game on pc|for pc and mac|for pc and linux|for the pc|"
                 r"nintendo switch|nintendo 3ds|playstation [345]|ps[345]|playstation vita|"
                 r"xbox(?: one| series [xs]| 360)|google play|app store|ios and android|"
                 r"android and ios|your web browser|play in your browser)\b", re.I)
PRODUCT = re.compile(r"\b(?:video game|videogame|computer game|indie game|"
                     r"mobile game|pc game|mobile puzzle game|platformer|side.scrolling|"
                     r"point.and.click|first.person shooter|fps game|"
                     r"top.down shooter|gameplay trailer|visual novel|"
                     r"downloadable game|interactive software program)\b", re.I)
PROOF = re.compile(r"\b(?:saved games?|save slots?|checkpoint system|"
                   r"dynamic lighting|collision detection|game engine|"
                   r"screen resolution|keyboard and mouse|mouse and keyboard|"
                   r"drag and drop interface|click(?:ing)? (?:the|on) (?:screen|mouse|menu|button)|"
                   r"touchscreen|touch screen|gamepad|controller support|"
                   r"single.player mode|online matchmaking|"
                   r"programmed in unity|unity engine|unreal engine|"
                   r"first.person view|third.person camera|multiplayer servers?|"
                   r"real.time (?:physics|rendering|strategy)|in.game (?:menu|graphics|settings)|"
                   r"(?:deterministic|pixel perfect) collisions?|"
                   r"leaderboards?|downloadable demo|alpha build|"
                   r"beta build|screenshot from the game|"
                   r"keyboard controls|render\w* at \d+|steam (?:key|code|download))\b", re.I)
DELIVERY = re.compile(r"\b(?:download|installer|activation key|release on|game for pc|available on|"
                      r"native build|browser game|digital copy of the game|pre.alpha|"
                      r"key for the game|receive a copy of the game|ported to|"
                      r"playable demo|developing for|game supports|playable on)\b", re.I)
MIXED = re.compile(r"\b(?:board games?|table ?top games?|role playing book|"
                   r"tabletop rpg|pen.and.paper|ttrpg|tabletop campaign|"
                   r"gm tool|dm tool|virtual tabletop|game master tool|"
                   r"rollable table|dcc rpg|hexcrawl|hex crawl|"
                   r"reference for (?:gms|dms)|"
                   r"print.and.play|printable terrain|tabletop rules|"
                   r"rulebooks?|physical game|pdf rules|campaign setting book|"
                   r"earlier campaign|previous campaign|original campaign|relaunch|"
                   r"earlier kickstarter|not a video game|miniatures for)\b", re.I)
NATIVE_FIELDS = (
    "platform", "native_id", "title", "launch_utc", "canonical_url", "archive_url", "capture",
    "source_sha256", "native_id_and_date_witness", "retained_local_row", "prior_source_checkpoint",
)


def norm(value):
    return re.sub(r"\s+", " ", (value or "")).strip()


def inspect(row):
    title, pitch, story = (norm(row.get(k)) for k in ("title", "blurb", "story"))
    if not (len(story) > 160 and EXE.search(story)):
        return None
    prospect = title + " " + pitch + " " + story[:750]
    if not (product := PRODUCT.search(prospect)):
        return None
    other = [norm(s) for key in ("alternate_blurbs", "alternate_topic_texts", "alternate_reward_texts", "rewards")
             for s in row.get(key) or []]
    if any(MIXED.search(t) for t in (title, pitch, story, *other)):
        return None
    release = None
    for platform in EXE.finditer(story):
        small = story[max(0, platform.start() - 115):platform.end() + 85]
        if DELIVERY.search(small):
            release = platform.group()
            break
    if not release:
        return None
    proof = PROOF.search(story)
    if not proof:
        return None
    # Match the role in the description to an independent funded download or executable test.
    return dict(rule="original_creator_executable_platform_and_controls", digital_format=product.group(),
                release_platform=release, interface_evidence=proof.group())


def main(repo, prev, corpus, folder):
    _, reviewed = replay(repo, prev)
    with gzip.open(folder / "legacy-credited-native.json.gz", "rt") as source:
        historic = {int(n) for n in json.load(source)}
    counts = Counter()
    with (folder / "executable-review-provisional.ndjson").open("w") as out:
        for record in map(json.loads, corpus.open()):
            key = int(record["native_id"])
            if key in historic or ("Kickstarter", key) in reviewed:
                continue
            counts["open_native_ids"] += 1
            if (proof := inspect(record)):
                counts["provisional_decisions"] += 1
                row = {**{k: record.get(k) for k in NATIVE_FIELDS}, **proof, "verdict": "excluded",
                       "opening": norm(record.get("story"))[:350], "original_pitch": record.get("blurb")}
                print(json.dumps(row, ensure_ascii=False), file=out)
    with corpus.open("rb") as stream:
        counts_by_check = {"source_sha256": file_digest(stream, "sha256").hexdigest(),
                           "checkpoints": dict(counts)}
    (folder / "executable-review-audit.json").write_text(json.dumps(counts_by_check, indent=2) + "\n")
    print(counts)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
