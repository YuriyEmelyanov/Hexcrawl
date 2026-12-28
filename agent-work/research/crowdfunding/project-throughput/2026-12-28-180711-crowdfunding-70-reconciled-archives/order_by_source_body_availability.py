"""Prioritize available original campaign bodies while retaining every eligible locator."""
from collections import Counter
import json
from hashlib import file_digest
from pathlib import Path
import sys

def main(folder, prior):
    path = folder / "overlap-cursor.ndjson"
    audit_path = folder / "selection-audit.json"
    by_collection = json.loads(prior.read_text())
    rows = list(map(json.loads, path.open()))
    def key(row):
        group = row["collection"]
        sample = by_collection.get(group, {})
        stories = sample.get("body_at_least_150", 0)
        thin = sample.get("body_below_150", 0)
        # Keep new pre-2020 sources in the queue while prioritizing the era with
        # first-party narrative bodies. Use observed yields on established sources.
        likely_rich = stories * 2 >= stories + thin if stories + thin >= 20 else group < "CC-MAIN-2020"
        return (not likely_rich, not bool(row.get("frame_native_id")),
                row["suffix"] != "description", row["suffix"] == "rewards", row["route"])
    rows.sort(key=key)
    path.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows))
    audit = json.loads(audit_path.read_text())
    with path.open("rb") as stream:
        audit["selected_sha256"] = file_digest(stream,"sha256").hexdigest()
    audit["source_order"] = "Prefer collections with original creator bodies, then known open native IDs. Keep all eligible locators including sparse collections."
    audit["source_body_availability_evidence"] = json.loads((folder/"stage-config.json").read_text())["previous"].rsplit("/",1)[0]+"/source-body-availability-audit.json"
    audit["available_by_collection"] = dict(Counter(row["collection"] for row in rows))
    audit_path.write_text(json.dumps(audit,indent=2)+"\n")
    print({"eligible":len(rows),"first_collections":dict(Counter(row["collection"] for row in rows[:1500]))},flush=True)

if __name__ == "__main__":
    main(*map(Path,sys.argv[1:]))
