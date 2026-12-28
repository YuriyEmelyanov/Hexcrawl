"""Recreate the frozen author-budget queue used for manual two-witness checks."""
import argparse
from hashlib import file_digest
import json
from pathlib import Path
import re

from boomstarter_creator_budget import norm

BUDGET = re.compile(
    r"средства (?:пойдут|будут|необходимы)|деньги (?:пойдут|будут)|собранн\w* средств\w*|"
    r"цель (?:сбор\w*|нашего проект\w*)|собираем (?:деньги|средства) на|"
    r"помогите нам (?:купить|закупить|оплатить|построить|издать|выпустить|создать|восстановить)|"
    r"потратим на|средства нужны на|денежные средства нужны|ваши деньги пойдут|"
    r"направить средства на|закупим|необходимо приобрести|необходимая сумма"
)


def build(selected_ids, sources):
    eligible = {}
    for location in sources:
        with location.open() as source:
            for row in map(json.loads, source):
                native_id = row.get("native_id")
                if native_id not in selected_ids or native_id in eligible:
                    continue
                if not (row.get("pledged_rub") or row.get("supporters")):
                    continue
                story = norm(row.get("story"))
                match = BUDGET.search(story)
                if match:
                    excerpt = story[max(0, match.start() - 17):match.end() + 130]
                    eligible[native_id] = (row["title"], row.get("pitch"), excerpt, story)
    return eligible


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("manifest", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("sources", nargs="+", type=Path)
    args = cli.parse_args()
    manifest = json.loads(args.manifest.read_text())
    ordered_ids = manifest["ordered_native_ids"]
    rows = build(set(ordered_ids), args.sources)
    if set(rows) != set(ordered_ids):
        raise SystemExit("Native archive rows do not reproduce the frozen queue manifest")
    with args.output.open("w") as stream:
        for native_id in ordered_ids:
            print(json.dumps([native_id, *rows[native_id]], ensure_ascii=False), file=stream)
    with args.output.open("rb") as stream:
        sha256 = file_digest(stream, "sha256").hexdigest()
    if sha256 != manifest["frozen_queue_sha256"]:
        raise SystemExit("Rebuilt frozen queue digest does not match the manifest")
    print(f"Verified {len(ordered_ids)} ordered native cases, SHA-256 {sha256}")
