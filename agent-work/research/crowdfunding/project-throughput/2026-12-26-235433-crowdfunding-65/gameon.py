"""Join publisher verdicts to preserved native originals from Game On Tabletop."""
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit, urlunsplit

repo,folder=map(Path,sys.argv[1:])
archive=Path("agent-work/research/crowdfunding/project-throughput/crowdrepublic-and-gameon-original/gameon-cf.jsonl.gz")
rules=json.loads((folder/"gameon-judgments.json").read_text())
applied=set()
with gzip.open(repo/archive,"rt") as source,(folder/"gameon-decisions.ndjson").open("w") as out:
    for row in map(json.loads,source):
        key=str(row["id"])
        if key not in rules or key in applied or not row["v"].startswith("U:"):
            continue
        url=urlsplit(row["source"])
        if not url.path.startswith(f"/cf{key}/") or not row["digest"]:
            raise ValueError(f"Native campaign path or digest mismatch: {key}")
        reason,links=rules[key]
        applied.add(key)
        result={"platform":"Game On Tabletop","native_id":row["id"],"canonical_url":urlunsplit((url.scheme,url.netloc,url.path,"","")),
                "launch_utc":row["start"],"title":row["title"],"archive":archive.as_posix(),
                "capture_sha256":row["digest"],"status":"excluded_confirmed_nonregional_scope",
                "rule":reason,"format_evidence":links}
        print(json.dumps(result,ensure_ascii=False),file=out)
if applied!=set(rules):
    raise ValueError("A named game is missing from native campaign archive")
