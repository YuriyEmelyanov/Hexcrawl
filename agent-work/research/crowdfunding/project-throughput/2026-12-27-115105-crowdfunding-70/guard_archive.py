"""Apply the pre-v6 identity guard and commercial scope refinements to candidate ledgers."""
import json
from pathlib import Path
import re
import sys

repo, report, *targets = map(Path, sys.argv[1:])
manifest_path = repo / "agent-work/research/crowdfunding/project-throughput/2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
history = {}
for part in manifest["parts"]:
    data = json.loads((repo / part["ref"]).read_text(encoding="utf-8"))
    for value in data.get("Kickstarter", []):
        history[int(value)] = part["ref"]

mixed = re.compile(
    r"(?i)\b(?:supplements? and|bonus (?:rpg|game)|game and book|"
    r"world.{0,30}anyone can participate|new innovate life savings product|"
    r"roleplaying|role.playing|map packs?|virtual tabletop)\b"
)
proof = {}
for target in targets:
    included = []
    held = []
    for row in map(json.loads, target.open(encoding="utf-8")):
        i = row["native_id"]
        if i in history:
            held.append({"native_id":i, "status":"known_identity_hold", "prior_guard_ref":history[i]})
        elif mixed.search(row.get("pitch", "")+" "+row.get("title", "")):
            held.append({"native_id":i, "status":"offer_scope_hold", "title":row["title"], "source":row["canonical_url"]})
        else:
            included.append(row)
    target.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in included), encoding="utf-8")
    proof[target.name] = {"accepted":len(included),"held":held}
report.write_text(json.dumps({"guard":manifest_path.relative_to(repo).as_posix(),"held_per_ledger":proof},ensure_ascii=False,indent=2)+"\n", encoding="utf-8")
