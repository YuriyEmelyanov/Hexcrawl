"""Publish bounded archive receipts and exact remaining source positions."""
import base64
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlsplit
from native_archive import route

root=Path(__file__).parent
manifest={}
def write(name,obj):
    (root/name).write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":"))+"\n")

def records(path):
    with path.open() as f:
        return list(map(json.loads,f))

def pack(stem,rows,size):
    for p in root.glob(stem+"-*.ndjson.gz.b64"):
        p.unlink()
    for start in range(0,len(rows),size):
        payload=b"".join((json.dumps(x,ensure_ascii=False,separators=(",",":"))+"\n").encode() for x in rows[start:start+size])
        packed=gzip.compress(payload,mtime=0)
        name=f"{stem}-{start:04d}.ndjson.gz.b64"
        (root/name).write_bytes(base64.b64encode(packed)+b"\n")
        manifest[name]={"rows":min(size,len(rows)-start),"ndjson_sha256":sha256(payload).hexdigest(),
                        "packed_sha256":sha256(packed).hexdigest()}

def source_row(row):
    fields=("url","status","mime","filename","offset","length","collection","capture_timestamp",
            "index_row","index_receipt","route","expected_native_id")
    return {k:row[k] for k in fields if k in row}

direct=records(root/"originals.ndjson")+records(root/"success-originals.ndjson")
tracker=records(root/"tracker.ndjson")
retained_ids=set(json.loads((root/"next-native-ids.json").read_text()))
known_routes={r["route"]:r["native_id"] for r in records(root/"direct-roster.ndjson")}
collections=[json.load(p.open()) for p in sorted((root/"boom-index").glob("*.json"))]
direct_positions={}
for path in sorted((root/"boom-index").glob("*.ndjson")):
    for row in records(path):
        loc=urlsplit(row["url"])
        canonical=route(row["url"])
        ident=known_routes.get(canonical)
        if loc.query or loc.fragment or ident not in retained_ids:
            continue
        if row.get("mime-detected",row.get("mime")) not in {"text/html","application/xhtml+xml"}:
            continue
        key=(ident,row["capture_timestamp"],row["url"])
        assert key not in direct_positions or source_row(row)==source_row(direct_positions[key])
        direct_positions[key]=dict(row,route=canonical,expected_native_id=ident)
direct_seen={(r["expected_native_id"],r["capture_timestamp"],r["url"]) for r in direct}
direct_remainder=[source_row(r) for key,r in sorted(direct_positions.items()) if key not in direct_seen]
tracker_seen={urlsplit(r["url"]).path.rstrip("/") for r in tracker}
tracker_pending=records(Path("batch107/tracker-pending.ndjson"))
tracker_next=[source_row(r) for r in tracker_pending if urlsplit(r["url"]).path.rstrip("/") not in tracker_seen]

def receipt(row):
    core=source_row(row)
    for k in ("body_sha256","warc_target","transport","error","http_status","native_id",
            "title","pitch","positive_launch_witness","outcome_evidence","canonical_url","mode","goal_rub",
            "pledged_rub","supporters","timer_text","public_state","closing_text",
            "boomstarter_links","tracker_pitch","platform_asset_id_candidates","archived_sponsors_candidates",
            "collected_original_rub"):
        if k in row:
            core[k]=row[k]
    return core
picked=set()
for file in root.glob("decisions-*.ndjson"):
    for row in records(file):
        source=row["source"]
        picked.add((source["warc_target"],source["capture_timestamp"],source["body_sha256"]))

def picked_old(rows, start):
    return [r for i,r in enumerate(rows) if i>=start or
            (r.get("warc_target"),r["capture_timestamp"],r.get("body_sha256")) in picked]

pack("original-receipts",[receipt(r) for r in picked_old(direct,326)],110)
pack("mirror-receipts",[receipt(r) for r in picked_old(tracker,780)],100)
pack("original-remainder",direct_remainder,285)
pack("mirror-remainder",tracker_next,380)
success_attempted={r["expected_native_id"] for r in records(root/"success-originals.ndjson")}
success_routes={r["route"]:r["native_id"] for r in records(root/"success-roster.ndjson")}
success_remainder=[]
for r in records(root/"success-index"/"bounded-snapshot-positions.ndjson"):
    ident=success_routes.get(route(r["url"]))
    if ident not in success_attempted:
        success_remainder.append(source_row(dict(r,expected_native_id=ident,route=route(r["url"]))))
pack("dated-success-remainder",success_remainder,285)
a=json.loads((root/"merge-audit.json").read_text())
write("archive-audit.json",{"index_collections":collections,"index_captures":sum(c.get("matched",0) for c in collections),
    "original_exact_routes_remaining":len({r["expected_native_id"] for r in direct_remainder}),
    "original_unread_capture_positions":len(direct_remainder),
    "original_ids_with_unread_first_capture":len({r["expected_native_id"] for r in direct_remainder}-{r["expected_native_id"] for r in direct}),
    "mirror_unread_routes":len(tracker_next),"mirror_source_count":len(tracker_pending),
    "dated_success_candidates_remaining":len(success_remainder),"cohorts":json.loads((root/"cohorts.json").read_text()),
    "dated_success_recovery":json.loads((root/"successful-join-audit.json").read_text()),
    "new_population_file":"population-update.json",
    "original_identity_match":a["direct_exact_original_rows"],"reviewed":a["reviewed"],"evidence_packs":manifest,
    "transport_failures":{"original":dict(Counter(r.get("error",r["transport"]) for r in direct if r["transport"]!="response")),
                          "tracker":dict(Counter(r.get("error",r["transport"]) for r in tracker if r["transport"]!="response"))},
    "previous_parser_issues":"Reused prior verified extraction routines."})
