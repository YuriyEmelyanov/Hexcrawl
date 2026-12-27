"""Freeze complete source records from active retrieval before the coverage replay."""
import gzip
import json
from pathlib import Path
import sys

def freeze(path):
    clean=[]
    data=path.read_bytes()
    lines=data.splitlines(keepends=True)
    for line in lines:
        if not line.endswith(b"\n"):
            continue # An active transport writer may be flushing a final partial row.
        json.loads(line)
        clean.append(line)
    return b"".join(clean)

def main(folder, pilot):
    for old in folder.glob("saved-attempt-*.ndjson"):
        old.unlink()
    files=[pilot,folder/"manually-read-original.ndjson",*sorted(folder.glob("startmen-*-results.ndjson"))]
    for i,source in enumerate(files):
        destination=folder/f"saved-attempt-{i:02d}.ndjson"
        data=freeze(source)
        destination.write_bytes(data)
    for stem in ["startmen-multicapture-index","startmen-alternate-wave-1",
                 "startmen-alternate-wave-2","startmen-tail-recent-index","startmen-tail-gap-index"]:
        f=folder/f"{stem}.json"
        (folder/f"{stem}.json.gz").write_bytes(gzip.compress(f.read_bytes(),mtime=0))

if __name__=="__main__":
    main(*(Path(x) for x in sys.argv[1:3]))
