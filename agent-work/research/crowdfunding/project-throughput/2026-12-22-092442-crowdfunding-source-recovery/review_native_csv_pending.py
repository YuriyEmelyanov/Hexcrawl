"""Re-review unresolved rows of pinned native exports using creator-stated deliverables."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re

import review_concrete_categories
import review_console_and_publications
import review_csv
import review_digital_distribution
import review_explicit_premises
import review_local_deliverables
import review_named_offers
import review_narrative_formats
import review_realworld_uses

ROOT = Path(__file__).parent
ORIGINAL = (review_console_and_publications.exclusion, review_digital_distribution.exclusion,
            review_explicit_premises.exclusion, review_narrative_formats.exclusion,
            review_realworld_uses.exclusion, review_named_offers.exclusion,
            review_local_deliverables.exclude_local, review_concrete_categories.exclusion)
GUARD = re.compile(
    r"\b(?:hex(?:[ -]?(?:crawl|map|grid|tile|based|agon))|point[ -]?crawl|table[ -]top|"
    r"role[ -]?playing|TTRPG|RPG|DND|D\s*&\s*D|dungeons and dragons|pathfinder|OSR|OSE|"
    r"board[ -]?games?|card[ -]?games?|miniatures?|dice|gamebooks?|game masters?|"
    r"maps?|map[ -]?making|cartograph\w*|interactive fiction|choose[ -]your[ -]own[ -]adventure|"
    r"adventure module|campaign (?:setting|rules)|rulebooks?|also includ\w*|comes with|"
    r"bundle\w*|along with)\b", re.I
)
CLAIM = re.compile(
    r"\b(?:we(?:'re| are) (?:mak\w*|produ\w*|launch\w*|open\w*|publish\w*|build\w*|develop\w*)|"
    r"help (?:me|us) (?:make|write|print|publish|produce|release|record|shoot|finish|open|launch|fund|"
    r"buy|start|deliver|manufacture|bring|equip|build|attend|organize|organise|send|pay|install)|"
    r"(?:our|my) (?:debut|first|second|new|upcoming|latest|next)\b|"
    r"(?:funding|funds|money) (?:will|to|for|goes)|(?:fund|back|support) (?:our|this|my|the)|"
    r"designed (?:to|for|by)|made (?:from|with)|"
    r"raising (?:funds|money)|raise money (?:to|for))\b", re.I
)
ROLE = re.compile(
    r"\b(?:producer|director|cast|premiere|manuscript|paperback|hardcover|made from|designed for|"
    r"hand[ -]made|hand[ -]crafted|shipping|recording studio|menu|installation|app store)\b", re.I
)


def decide(title, pitch, category):
    if category:
        for rule in ORIGINAL:
            result = rule(title, pitch, category)
            if result[0]:
                return result
    elif len(pitch) >= 55:
        digital = review_digital_distribution.exclusion(title, pitch, "games/video games")
        if digital[0]:
            return digital
        if not GUARD.search(title + " " + pitch):
            if (what := CLAIM.search(pitch)) or (what := ROLE.search(pitch)):
                result = review_csv.exclusion(title, pitch, None)
                if result[0] and abs(what.start() - pitch.lower().find(result[1].lower().split(" | ")[0])) <= 110:
                    return result[0] + "_with_creator_context", f"{result[1]} | {what.group()}"
            for test_category, tester in (
                ("publishing", review_narrative_formats.exclusion),
                ("food", review_local_deliverables.exclude_local),
                ("design", review_local_deliverables.exclude_local),
                ("technology/technology", review_named_offers.exclusion),
            ):
                if result := tester(title, pitch, test_category):
                    if result[0]:
                        return result[0] + "_creator_text_only", result[1]
    return None, "Original pitch does not establish a distinct deliverable"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--exclude-ids", required=True, type=Path)
    args = parser.parse_args()
    prior = set(json.loads(args.exclude_ids.read_text()))
    old_exclude = review_csv.exclusion
    for ix, name in enumerate(("parinsights", "riley")):
        manifest = json.load(gzip.open(ROOT / f"{name}-pending.json.gz", "rt"))
        pending = {row[0]:row for row in manifest["rows"]}
        lookup = {int(row[3].rsplit("#L", 1)[1]):row[0] for row in manifest["rows"]}
        local_rows = {r[-1]:r for p in ROOT.glob(f"ks-csv-{ix}-*.json") for r in json.loads(p.read_text())
                      if r[-1] in lookup and r[0] == lookup[r[-1]] and pending[r[0]][2] == r[6]}
        review_csv.exclusion = old_exclude
        base_rule = old_exclude
        def combined(title, pitch, category):
            review_csv.exclusion = base_rule
            try:
                return decide(title, pitch, category)
            finally:
                review_csv.exclusion = combined
        review_csv.exclusion = combined
        source = next(iter(pending.values()))[3].rsplit("#L",1)[0]
        decided, _, _ = review_csv.publication_rows(source,local_rows.values(),prior,set())
        evidence = {r[0]:r[3] for r in local_rows.values()}
        for verdict in decided:
            verdict["original_pitch"] = evidence[verdict["native_id"]]
        prior.update(v["native_id"] for v in decided)
        counts = dict(input=len(pending), original_rows_joined=len(local_rows),
                      already_reviewed=sum(k in prior for k in pending)-len(decided),
                      output=len(decided), by_status=dict(Counter(v["status"] for v in decided)),source=source)
        (ROOT / f"0924-{name}-candidate-review.json").write_text(json.dumps({"meta":counts,"rows":decided},ensure_ascii=False))
        print(name, counts)


if __name__ == "__main__":
    main()
