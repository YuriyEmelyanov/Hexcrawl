"""Extract already saved original author fields for open native Ulule identities."""
import base64
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata

root = Path(__file__).parent
repo = root.parent
raw = gzip.decompress(base64.b64decode((repo/"batch123/open-status.json.gz.b64").read_bytes()))
opened = dict(json.loads(raw))
ids = {i for i,reason in opened.items() if reason == "unresolved_original_creator_scope"}
assert len(ids) == 2722
tally = Counter()
with (root/"author-text.ndjson").open("w") as out:
    for folder in ("batch97", "batch98"):
        with (repo/folder/"reward-captures.ndjson").open() as source:
            for row in map(json.loads,source):
                i=row["native_id"]
                if i not in ids:
                    continue
                prescribed = [row["fields"][key]["paragraphs"] for key in ["description","description_funding"]]
                rewards = [[r["id"],r["titles"],r["paragraphs"]] for r in row["reward_details"]]
                tally["rows"]+=1
                tally["full_content"]+=bool(prescribed[0])
                tally["funding"]+=bool(prescribed[1])
                tally["rewards"]+=bool(rewards)
                tally["neither"]+=not any(prescribed) and not rewards
                result = {"id":i,"t":row["title"],"p":row["pitch"],"d":prescribed[0],
                          "f":prescribed[1],"r":rewards, "s":row.get("supporters_count")}
                print(json.dumps(result,ensure_ascii=False),file=out)
print(tally)
