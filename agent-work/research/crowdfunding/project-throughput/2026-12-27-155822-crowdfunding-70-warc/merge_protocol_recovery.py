"""Combine the original queue and the protocol-version recovery with one row per native ID."""
import json
from pathlib import Path
import sys
from collections import Counter

folder=Path(sys.argv[1])
raw=folder/"source-first-pass.ndjson"
recovered={r["index"]:r for r in map(json.loads,(folder/"protocol-recovered.ndjson").open())}
protocol_stats=Counter()
with (folder/"full-source.ndjson").open("w") as stream:
    for row in map(json.loads,raw.open()):
        if replacement:=recovered.get(row["index"]):
            assert row["native_id"]==replacement["native_id"]
            assert row.get("reason")=="not_original_http_200_response"
            protocol_stats[replacement.get("reason") or "original_identity_verified"]+=1
            row={**replacement,"previous_source_status":"not_original_http_200_response"}
        print(json.dumps(row,ensure_ascii=False),file=stream)
(folder/"warc-protocol-audit.json").write_text(json.dumps({
    "original_false_negative_condition":"Archived HTTP/1.0 200 response rejected by the former HTTP/1.1-only parser.",
    "verified_recovery_results":protocol_stats,"example_refs":"warc-failure-sample.json",
},indent=2)+"\n")
