"""Preserve original public CDX request metadata under distinct window labels."""
import json
from pathlib import Path
import shutil
import sys

dst=Path(sys.argv[1])
sources=[Path(p) for p in sys.argv[2:]]
def requests(path):
    with (path/"partitioned-transport.ndjson").open() as stream:
        return [json.loads(line) for line in stream if line.endswith("\n")]

with (dst/"partitioned-transport.ndjson").open("w") as out:
    for source in sources:
        for record in requests(source):
            name=record["file"]
            if not (source/name).is_file():
                continue
            archived=source.name+"-"+name
            shutil.copyfile(source/name,dst/archived)
            print(json.dumps({**record,"file":archived,"window":source.name}),file=out)
