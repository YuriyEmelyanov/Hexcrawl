"""Package the independently recovered and adjudicated Ulule work."""
import gzip
from collections import Counter
import json
from hashlib import sha256
from pathlib import Path
import sys

folder=Path(sys.argv[1])
previous=Path(sys.argv[2])
directory=sys.argv[3]
retrieval=json.loads((folder/"retrieval-summary.json").read_text())
retried={}
decided={}
for path in folder.glob("ulule-*-decisions.ndjson"):
    for row in map(json.loads,path.open()):
        decided[row["native_id"]]=row["rule"]
for queue, result in zip(map(json.loads,(folder/"retry-queue.ndjson").open()),
                         map(json.loads,(folder/"retry-source.ndjson").open()),strict=True):
    native=queue["native_id"]
    assert native==result["native_id"]
    retried[native]={
        "native_id":native,"prior_queue_position":queue["prior_queue_position"],
        "source_url":result["source_url"],"source_status":result["status"],
        "sha256":result.get("body_hash"),
        "review_status":"reviewed_new" if native in decided else "hold",
        "rule":decided.get(native),
    }
retry_marks="\n".join(json.dumps(row,ensure_ascii=False) for row in retried.values())+"\n"
contents=gzip.compress(retry_marks.encode(),mtime=0)
(folder/"ulule-recovered-requests.ndjson.gz").write_bytes(contents)
retrieval["retry_of_prior_unavailable"]={
    "count":len(retried),"results":dict(Counter(row["source_status"] for row in retried.values())),
    "decisions":sum(row["review_status"]=="reviewed_new" for row in retried.values()),
    "ref":"ulule-recovered-requests.ndjson.gz","sha256":sha256(contents).hexdigest(),
}
retrieval["previously_retrieved_funded_production_resolution"]={
    "decisions":sum(1 for _ in (folder/"ulule-older-funded-production-decisions.ndjson").open()),
    "scope":"Older Ulule holds, read against specific creator funding or budget evidence."
}
(folder/"retrieval-summary.json").write_text(json.dumps(retrieval,ensure_ascii=False,indent=2)+"\n")
cursor=retrieval["queues"]["compact"]
method={
    "method_audit":{"Ulule":"Match platform-native ID, original launch date and public route. Decide from named creator deliverables and funding details; adjudicate protected map candidates from provider and publisher evidence.",
                    "Kickstarter archive scout":"Inventory only. Compare exact candidates to reviewed native IDs and historical capture ranges. A spot check verifies route, native ID and date on returned archive rows."},
    "updates":{
        "Ulule":{
            "next":("Resume remaining dated Ulule archive queue at position "+str(cursor["next_position"])+"."
                    if cursor["next_position"] else
                    "The indexed 8,843 archived request positions have been attempted. Reopen held projects when a new full source or scope witness exists."),
            "retrieval_cursor_ref":directory+"/retrieval-summary.json",
            "archive_resume_next_position":cursor["next_position"],
            "last_archive_request_position":cursor["attempted"],
            "verified_primary_scope_ref":directory+"/material-checks.json",
        },
        "Kickstarter":{
            "next":"Use the frozen unrequested original Common Crawl story captures for native Kickstarter campaigns, starting with 2010–2018. Count only reproducible campaign-scope decisions.",
            "warc_scope_inventory":directory+"/warc-inventory.json",
            "warc_queue_manifest":directory+"/warc-queue-manifest.json",
            "warc_probe":directory+"/warc-pilot-summary.json",
            "warc_batch_scope_size":2856
        },
    }
}
(folder/"method.json").write_text(json.dumps(method,ensure_ascii=False,indent=2)+"\n")
