import json
from pathlib import Path
import sys
import reconcile
from collections import Counter
import random

repo = Path("batch70/repo")
audit, seen = reconcile.replay(repo, Path(sys.argv[1]))
paths = [Path(p) for p in sys.argv[2:]]
for path in paths:
    local = set()
    counts = Counter()
    pathout = Path("batch70/next13") / (path.parent.name + "-pending.ndjson")
    with path.open() as inp, pathout.open("w") as out:
        for line in inp:
            r = json.loads(line); ident, _ = reconcile.record_identity(r, path)
            if r.get("reason") or ident in local or ident in seen:
                continue
            if r.get("platform") == "Ulule" and r.get("status") != "retrieved":
                continue
            local.add(ident)
            out.write(line)
    print(path, len(local))
