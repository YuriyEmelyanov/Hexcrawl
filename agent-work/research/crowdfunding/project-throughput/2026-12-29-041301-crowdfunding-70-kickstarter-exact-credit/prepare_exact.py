"""Join the exact Kickstarter queue with preserved archived first-party summaries."""
import argparse
import gzip
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("archive", type=Path)
parser.add_argument("cursor", type=Path)
parser.add_argument("prior", type=Path)
parser.add_argument("out", type=Path)
args = parser.parse_args()
queue = json.loads(args.cursor.read_text())
prior = set(json.loads(args.prior.read_text()))
sources = {}
routes = defaultdict(set)
titles = defaultdict(set)
dates = defaultdict(set)
def route(url):
    return urlsplit(url).path.lower().rstrip("/").partition("/projects/")[2]
def title(value):
    return " ".join(re.findall(r"\w+",re.sub(r"\b(?:relaunch\w*|cancelled|canceled|suspended)\b","",value.casefold())))
for ref in sorted({p[1] for p in queue}):
    path = args.archive / ref.replace("/","__")
    body = path.read_bytes()
    decoded = gzip.decompress(body).decode() if path.suffix==".gz" else body.decode()
    rows = [json.loads(s) for s in decoded.splitlines() if s.strip()]
    sources[ref] = (sha256(body).hexdigest(),rows)
    for row in rows:
        native = int(row["native_id"])
        routes[route(row["canonical_url"])].add(native)
        if row.get("title"):
            titles[title(row["title"])].add(native)
        if row.get("launch_utc"):
            dates[native].add(row["launch_utc"])
out = []
for native, ref, pos, status in queue:
    digest, rows = sources[ref]
    row = rows[pos-1]
    assert int(row["native_id"])==native
    reason = None
    canonical = route(row["canonical_url"])
    if native in prior or status!="no_new_verified_verdict":
        reason = "prior_credit_or_preexisting_identity_hold"
    elif (not canonical or routes[canonical]!={native} or titles[title(row["title"])]!={native}
          or len(dates[native])!=1 or re.search(r"\b(?:relaunch\w*|reboot|second campaign|cancel[l]?ed)\b",row["title"]+" "+row["pitch"],re.I)):
        reason = "alias_or_date_hold"
    elif not row.get("pitch") or not (row.get("source_capture") or row.get("archive_url")):
        reason = "creator_description_unavailable"
    elif not "2010-01-01" <= row["launch_utc"][:10] < "2026-12-04":
        reason = "outside_saved_population_window"
    out.append(dict(row,archive_ref={"path":ref,"line":pos,"sha256":digest},hold_reason=reason))
args.out.write_text("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in out))
print(len(out),"rows",sum(not x["hold_reason"] for x in out),"exact candidates")
