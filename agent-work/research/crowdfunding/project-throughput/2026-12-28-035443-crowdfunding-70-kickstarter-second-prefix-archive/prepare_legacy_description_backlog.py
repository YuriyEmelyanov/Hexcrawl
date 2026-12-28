"""Find unresolved original Kickstarter captures eligible for the improved HTML reader."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

from kickstarter_wayback import project_url
from reconcile import replay

repo, work, checkpoint = map(Path, sys.argv[1:4])
input_paths = [Path(value) for value in sys.argv[4:]]
credited = set(json.load(gzip.open(work/"legacy-credited-native.json.gz","rt")))
credited.update(native for platform,native in replay(repo,checkpoint)[1] if platform=="Kickstarter")
current = {row["frame_native_id"] for row in map(json.loads,(work/"archive-queue.ndjson").open())}
sources, first = {}, {}
blocked = Counter()
for filename in input_paths:
    holds = filename.with_name("kickstarter-wayback-holds.ndjson")
    if not holds.exists():
        continue
    accepted = {r["native_id"]:(r["archive_url"],r["source_sha256"])
                for r in map(json.loads,holds.open())
                if r.get("reason")=="offer_not_resolved_by_original_story_or_reward"}
    inputs = 0
    for line in filename.open():
        row=json.loads(line)
        native=row.get("native_id")
        if native not in accepted or (row["archive_url"],row["source_sha256"])!=accepted[native]:
            continue
        if row.get("story") or not row.get("rewards"):
            continue
        if project_url(row["original_url"])!=project_url(row["canonical_url"]):
            blocked["source_route_mismatch"]+=1
            continue
        if native in credited or native in current:
            blocked["credited_or_in_current_queue"]+=1
            continue
        inputs+=1
        candidate={k:row[k] for k in ("native_id","canonical_url","launch_utc","original_url","archive_url","source_sha256","capture","title")}
        candidate["source_frame"]=str(filename)
        candidate["expected_original_markup"]="Archived native page + pledge rows; original description field was blank."
        previous=first.get(native)
        if previous is False:
            continue
        if previous is not None and (project_url(previous["canonical_url"]),previous["launch_utc"])!=(
                project_url(row["canonical_url"]),row["launch_utc"]):
            blocked["named_native_conflict"]+=1
            first[native]=False
            continue
        if previous is None or candidate["capture"]>previous["capture"]:
            first[native]=candidate
    sources[str(filename)]={"input_name":filename.name,"matching_unresolved_captures":inputs}

ready=[]
routes=Counter(project_url(row["canonical_url"]) for row in first.values() if row)
for row in first.values():
    if row and routes[project_url(row["canonical_url"])]==1:
        ready.append(row)
    elif row:
        blocked["cross_id_route_conflict"]+=1
ready.sort(key=lambda r:(r["launch_utc"][:4]>"2018",not urlsplit(r["original_url"]).path.rstrip("/").endswith("/description"),r["launch_utc"],r["native_id"]))
out=work/"legacy-description-backlog.ndjson"
with out.open("w") as file:
    for row in ready:
        print(json.dumps(row,ensure_ascii=False),file=file)
summary={"ready_previously_blank_uncredited_native":len(ready),"input_sources":sources,
         "excluded":dict(blocked),"candidate_ledger_sha256":sha256(out.read_bytes()).hexdigest(),
         "reason":"The original reader omitted the js-full-description CSS class. Retry the public archive capture with the updated reader only when its native identity and original body digest can be verified.",
         "scope":"Place these behind the larger untouched archive queue. Confirm campaign scope before credit."}
(work/"legacy-description-backlog.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n")
print(summary)
