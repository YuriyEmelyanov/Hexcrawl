"""Preserve an immutable identity/status cursor without copying campaign stories."""
import hashlib
import json
from pathlib import Path
import sys

source,out=map(Path,sys.argv[1:3])
start,stop=map(int,sys.argv[3:5])
fields=("native_id","source_url","status","http","curl_exit","error_type","body_hash","source_fields","language")
digest=hashlib.sha256()
with out.open("w") as file:
    for position,line in enumerate(source.open(encoding="utf-8"),1):
        if position>stop:
            break
        if position<=start:
            continue
        record=json.loads(line)
        digest.update(line.encode())
        print(json.dumps(dict(position=position,**{k:record[k] for k in fields if k in record}),ensure_ascii=False),file=file)
print(digest.hexdigest())
