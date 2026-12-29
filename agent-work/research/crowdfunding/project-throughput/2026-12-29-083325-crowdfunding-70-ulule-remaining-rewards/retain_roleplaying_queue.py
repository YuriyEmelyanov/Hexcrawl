"""Preserve original field pointers for unresolved tabletop signals found in reward bodies."""
from hashlib import sha256
import json
from pathlib import Path
import re

root = Path(__file__).parent
needle = re.compile(
    r"\b(?:jeu[x]? de r[oô]le|hexcrawls?|hex travels?|bac [àa] sable|"
    r"tabletop role.playing|ttrpg|sc[eé]narios? (?:de jdr|jouables?))\b",
    re.IGNORECASE,
)
closed = set(json.loads((root / "credited-ids.json").read_text()))
queue = []
with (root / "reward-captures.ndjson").open() as source:
    for line in source:
        original = json.loads(line)
        if original["native_id"] in closed or not original.get("reward_details"):
            continue
        narrative = []
        for field in ("description", "description_funding"):
            block = original["fields"][field]
            for position, paragraph in enumerate(block["paragraphs"], 1):
                match = needle.search(paragraph)
                if match:
                    narrative.append({
                        "field": block["source_field"], "paragraph": position,
                        "excerpt": paragraph[max(0, match.start() - 65): match.end() + 180],
                    })
        reward = []
        for offer in original["reward_details"]:
            for position, paragraph in enumerate(offer["paragraphs"], 1):
                match = needle.search(paragraph)
                if match:
                    reward.append({
                        "reward_id": offer["id"], "reward_position": offer["position"],
                        "paragraph": position,
                        "excerpt": paragraph[max(0, match.start() - 65): match.end() + 180],
                    })
        identifying_text = " ".join((original["title"], original["pitch"]))
        if narrative or reward or needle.search(identifying_text):
            queue.append({
                "native_id": original["native_id"], "title": original["title"], "pitch": original["pitch"],
                "source_url": original["source_url"], "source_sha256": original["body_sha256"],
                "narrative_candidates": narrative[:3], "reward_candidates": reward[:3],
            })
queue.sort(key=lambda entry: (not entry["reward_candidates"], entry["native_id"]))
shards = []
for offset in range(0, len(queue), 30):
    filename = f"open-roleplaying-{offset:04d}.ndjson"
    chunk = queue[offset:offset + 30]
    target = root / filename
    payload = "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in chunk).encode()
    target.write_bytes(payload)
    shards.append({"file": filename, "rows": len(chunk), "sha256": sha256(payload).hexdigest()})
(root / "open-roleplaying-manifest.json").write_text(json.dumps({
    "candidate_rows": len(queue), "credited_rows": 0, "shards": shards,
}, indent=2) + "\n")
print(len(queue), "unresolved topical candidates")
