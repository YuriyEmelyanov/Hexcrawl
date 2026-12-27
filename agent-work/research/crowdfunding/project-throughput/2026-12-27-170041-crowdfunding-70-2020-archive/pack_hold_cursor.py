"""Preserve the complete native-ID hold queue with exact locators and evidence reasons."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

out=Path(sys.argv[1])
rows=[]
for name in ("creator-pitch-variant-holds.ndjson","variant-input-holds.ndjson","manual-variant-scope-holds.ndjson"):
    for row in map(json.loads,(out/name).open()):
        rows.append([row["native_id"],row["source_line"],row.get("source_row_in_line",0),
                     row["reason"],row.get("hold_signal"),row["launch_utc"]])
refs=[]
for i in range(0,len(rows),1250):
    piece=rows[i:i+1250]
    p=out/f"variant-hold-cursor-{i:05d}.ndjson.gz"
    data="".join(json.dumps(r,ensure_ascii=True,separators=(",",":"))+"\n" for r in piece).encode()
    p.write_bytes(gzip.compress(data,mtime=0))
    refs.append({"file":p.name,"row_count":len(piece),"sha256":sha256(p.read_bytes()).hexdigest()})
meta={"entry_fields":["native_id","source_line","source_row_in_line","reason","hold_signal","launch_utc"],
      "sources_ref":"source-file.json","count":len(rows),"by_reason":Counter(r[3] for r in rows),"parts":refs,
      "note":"Reconstruct exact archived text using source-file.json and the archived row locator. These held rows are excluded from coverage."}
(out/"variant-hold-cursor.json").write_text(json.dumps(meta,indent=2)+"\n")
method=json.loads((out/"method.json").read_text())
method["updates"]["Kickstarter"]["unresolved_cursor_ref"]=sys.argv[2]+"/variant-hold-cursor.json"
(out/"method.json").write_text(json.dumps(method,ensure_ascii=False,indent=2)+"\n")
