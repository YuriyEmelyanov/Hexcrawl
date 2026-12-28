"""Reconcile bounded output decisions against mixed-purpose terminology and reused offers."""
from collections import Counter, defaultdict
from pathlib import Path
import json
import re
import sys
import unicodedata

from scope_products import words

folder = Path(sys.argv[1])
frames = tuple(map(Path, sys.argv[2:]))
rows = [json.loads(line) for line in (folder / "original-direct-clause-decisions.ndjson").open()]
by_id = {str(row["native_id"]): row for row in rows}
assert len(by_id) == len(rows)

manual = json.loads((folder / "manual-holds.json").read_text())
ambiguity = words(r"game universe|game world|table.?top|d&d|dungeons?|"
                  r"miniature[s]?|game master|adventure game|collectible cards?|"
                  r"campaign guide|story game|interactive twist|"
                  r"roleplay\w*|mage characters|meeple|game accessories")
field_overlap = words(r"compendi\w*|map pack|for (?:the |our )?(?:game|players)|"
                      r"rules expansion|core book|interactive picture books?")
real_school_verb = words(r"renovat\w*|restor\w*|construct\w*|build\w*|"
                         r"outfit\w*|install\w*|physical studio|"
                         r"curriculum|taught|lessons|design and build|"
                         r"paperback|record\w*")


def nrm(text):
    text = unicodedata.normalize("NFKC", text or "").casefold()
    return " ".join(re.sub(r"[^\w]+", " ", re.sub(r"\((?:canceled|cancelled|suspended)\)", "", text)).split())


labels = {nrm(row["title"]) for row in rows}
pitches = {nrm(row["original_pitch"]) for row in rows}
seen_titles, seen_pitches = defaultdict(set), defaultdict(set)
provenance = {}
locations = {(row["frame"], row["frame_row"]): str(row["native_id"]) for row in rows}
for path in frames:
    with path.open() as stream:
        for index, line in enumerate(stream, 1):
            original = json.loads(line)
            native = str(original["native_id"])
            title = nrm(original.get("title"))
            pitch = nrm(original.get("pitch"))
            if title in labels and len(title) > 5:
                seen_titles[title].add(native)
            if pitch in pitches and len(pitch) > 18:
                seen_pitches[pitch].add(native)
            if locations.get((path.name, index)) == native:
                source_keys = ("source_url", "native_evidence_url", "archive_member", "archive_row",
                               "original_frame", "original_frame_row", "source_match", "source_sha256",
                               "variant_parent_frame", "variant_frame_row")
                provenance[native] = {key: original[key] for key in source_keys if original.get(key)}

holds, accepted = [], []
for row in rows:
    native = str(row["native_id"])
    title = nrm(row["title"])
    pitch = nrm(row["original_pitch"])
    other_ids = (seen_titles[title] | seen_pitches[pitch]) - {native}
    reason = manual.get(native)
    mixed = ambiguity.search(title + " " + pitch) or field_overlap.search(pitch)
    if not reason and other_ids:
        reason = "Same normalized title or complete pitch is bound to another native ID."
    if not reason and mixed:
        reason = "Possible mixed game/tabletop scope or interactive offer."
    if not reason and row["rule"].endswith("actual_building_and_use") and not real_school_verb.search(pitch):
        reason = "Observed school, studio or venue is not demonstrably the campaign output."
    row.update(original_provenance=provenance[native])
    if reason:
        row.update(verdict="held",reason=reason,alias_candidate_ids=sorted(other_ids))
        holds.append(row)
    else:
        accepted.append(row)

for filename, records in (("kickstarter-bounded-native-decisions.ndjson", accepted),
                          ("kickstarter-bounded-output-holds.ndjson", holds)):
    with (folder / filename).open("w") as stream:
        for row in records:
            print(json.dumps(row,ensure_ascii=False), file=stream)
audit = {
    "provisional": len(rows),
    "unique_after_quality_review": len(accepted),
    "hold_reasons": dict(Counter(r["reason"] for r in holds)),
    "by_rule": dict(Counter(r["rule"] for r in accepted)),
}
(folder/"bounded-output-qa.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit)
