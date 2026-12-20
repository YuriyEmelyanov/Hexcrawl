"""Screen dated Kickstarter rows using affirmative descriptions of specific products or services."""

from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import json

from field_pass import before, root, reg, signal, regional, core_guard, other_game_guard
from deliverable_pairs import exclude_inflight
from pending import pending_ids, source_rows
from review import KS, tidy

RULES = (
    ("restaurant-or-local-food-service", {"food"},
     r"\b(?:bakery|food truck|ice cream (?:shop|parlor|parlour)|coffee shop|brewpub|taco truck|"
     r"commercial kitchen|artisanal butcher shop|vegan caf[eé]|pizza restaurant|supper club)\b",
     r"\b(?:brick.and.mortar|open (?:up |our |a |an |the |my ){0,3}(?:own |first |new )?"
     r"(?:bakery|caf[eé]|food truck|restaurant|shop|parlor|parlour|kitchen)|"
     r"buy (?:a |an |our |new |used ){0,3}(?:oven|freezer|trailer|truck)|"
     r"(?:commercial|pizza|bread) oven|equipment for (?:our|the|a) kitchen|"
     r"kitchen build.out|(?:renovate|outfit|equip) (?:a|our|the) (?:truck|bakery|kitchen))\b"),
    ("purpose-built-camera-equipment", {"photography", "design", "technology", "film & video"},
     r"\b(?:camera (?:rig|slider|gimbal|mount|tripod|lens|strap|bag|stabilizer)|"
     r"lens (?:filter|hood|adapter|cap)|camera slider|ball.head tripod|DSLR (?:rig|stabilizer))s?\b",
     r"\b(?:cinematograph\w*|lens mount|capture (?:photographs|photos|footage|video)|"
     r"(?:digital|analog|mirrorless|SLR|DSLR) cameras?|"
     r"(?:alumini?um|carbon.fib[er]+|steel|leather|durable|adjustable|"
     r"foldable|motorized|portable|modular|compact|lightweight)\b)"),
    ("specified-bicycle-equipment", {"technology", "design", "fashion", "sports"},
     r"\b(?:(?:bike|bicycle|cycling) (?:helmet|lock|pedals?|light|seat|saddle|rack|fender|"
     r"handlebars|crankset|chainring)|(?:folding|electric|cargo|foldable) (?:bike|bicycle))s?\b",
     r"\b(?:ride\w*|cyclists?|cycl\w+ commut\w*|pedal\w*|weatherproof|battery|"
     r"alumini?um|crank|handlebars|waterproof|puncture|reflective|lumens?|titanium|"
     r"bike theft|carbon.fib[er]+|bicycle frame|front wheels?|rear wheels?|removable)\b"),
    ("purpose-built-drink-equipment", {"technology", "food", "design"},
     r"\b(?:coffee (?:grinder|dripper|brewer|roaster|scale)|"
     r"(?:espresso|cold.brew) (?:maker|machine)|wine (?:aerator|decanter)|"
     r"(?:beer|coffee) (?:keg|dispenser)|(?:portable|electric) kettle)s?\b",
     r"\b(?:pressure|stainless steel|ceramic|grind settings?|pour.over|steam|brew time|"
     r"tasting|filtration|brewing|extract\w*|coffee beans?|coffee grounds|temperature|"
     r"(?:glass|plastic|steel) carafe|aerat\w*|chilling|insulated)\b"),
    ("renovate-or-equip-civic-facility", {"art", "dance", "theater", "crafts", "music", "food"},
     r"\b(?:(?:our|the|a new) (?:dance studio|rehearsal space|recording studio|"
     r"community theatre|community theater|community garden|farmers market|print studio|"
     r"pottery studio|ceramics studio|art studio|art gallery|performance venue))\b",
     r"\b(?:lease|rent|renovate|refurbish|rental deposit|studio rent|equipment|"
     r"need (?:funding|funds) to (?:repair|remodel|relocate)|wheelchair access|"
     r"installing|replace (?:our|the) (?:roof|floor|lights)|funding (?:our|the) move)\b"),
)
RULES = [(name, categories, reg(obj), reg(use)) for name, categories, obj, use in RULES]
GAME = reg(r"\b(?:games?|TCG|CCG|playable|playtest\w*|gameplay|"
           r"companion (?:app|book|guide)|Dungeons? (?:&|and) Dragons)\b")


def main():
    pending = pending_ids()
    exclude_inflight(pending)
    for kind in ("deliverable-pairs", "physical-game-accessories", "explicit-pitch",
                 "creator-pitch", "video-catalog", "snapshot-pitches"):
        for row in json.loads((before / (kind + "-matches.json")).read_text()):
            pending.pop(row[1], None)
    for kind in ("earlytail", "replay"):
        with gzip.open(before / (kind + "-plan.json.gz"), "rt") as stream:
            for row in json.load(stream)["jobs"]:
                pending.pop(row[0], None)
    for row in json.loads((root / "field-matches.json").read_text()):
        pending.pop(row[1], None)
    for row in json.loads((root / "publisher-verified.json").read_text()):
        pending.pop(row["native_id"], None)
    results = []
    samples = defaultdict(list)
    by_year = defaultdict(Counter)
    for native, year, row_no, category, title, blurb, url in source_rows(pending):
        by_year[year]["dated_rows_examined"] += 1
        title, blurb = tidy(title), tidy(blurb)
        if not url or not KS.match(url) or len(title) < 3 or len(blurb) < 30:
            continue
        combined = title + " " + blurb
        if any(guard.search(combined) for guard in (signal, regional, core_guard, other_game_guard, GAME)):
            continue
        primary_category = category.split("/")[0]
        for name, categories, deliverable, purpose in RULES:
            if primary_category not in categories:
                continue
            product = deliverable.search(blurb)
            use = purpose.search(combined)
            if not product or not use:
                continue
            if product.group().casefold() in use.group().casefold() and not deliverable.search(title):
                continue
            record = [year, native, "exclude:" + name, row_no, [product.group(), use.group()], url]
            results.append(record)
            samples[name].append([sha256(str(native).encode()).hexdigest()[:10],
                                  native, title, blurb, category, url])
            by_year[year][name] += 1
            break
    results.sort()
    with (root / "deliverable-ledger.json.gz").open("wb") as stream:
        stream.write(gzip.compress(json.dumps(results, ensure_ascii=False).encode(), mtime=0))
    (root / "deliverable-audit.json").write_text(json.dumps(
        {name: sorted(rows)[:50] for name, rows in samples.items()}, ensure_ascii=False, indent=2))
    (root / "deliverable-stats.json").write_text(json.dumps(by_year, indent=2))
    print(len(results), dict(Counter(row[2] for row in results)), flush=True)


if __name__ == "__main__":
    main()
