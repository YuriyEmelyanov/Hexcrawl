"""Recover the exact recent route remainder while keeping old blank-story captures parked."""
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

earlier,target=map(Path,sys.argv[1:3])
def route(url):
    return urlsplit(url).path.rstrip("/").removesuffix("/description")
unopened=list(map(json.loads,(earlier/"untouched-captures.ndjson").open()))
ready=[r for r in unopened if not r.get("expected_capture_sha256")]
paths={route(r["original_url"]) for r in ready}
assert len(paths)==len(ready)
stock=[r for r in map(json.loads,(earlier/"route-stock.ndjson").open()) if route(r["canonical_url"]) in paths]
for name,rows in [("archive-queue",ready),("route-stock",stock)]:
    (target/(name+".ndjson")).write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
summary=json.loads((earlier/"summary.json").read_text())
audit={"prejoin_indexed_routes":len(ready),"ready_new_routes":len(ready),"stock_matched":len(stock),
       "direct_original_identity":len(ready)-len(stock),"held_before_retrieval":{},"prequeue_hold_refs":[],
       "orphaned_older_blank_story_hold_count":len(unopened)-len(ready),
       "archive_source_cursor":summary["next"]["kickstarter"]["new_wayback_archive_cursor"],
       "known_native_replay_checkpoint":summary["checkpoint_ref"],
       "source_selection":"Continue the distinct archived recent-creator tail. Reopen older blank-story captures only with new evidence."}
(target/"archive-queue-audit.json").write_text(json.dumps(audit,indent=2)+"\n")
