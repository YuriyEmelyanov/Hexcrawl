"""Reconcile a verified snapshot's queued native IDs with later batch decisions."""
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import sys


def main(source, decisions_path, destination):
    final = json.loads(decisions_path.read_text())
    reviewed = {row["native_id"] for row in final if row["platform"] == "Kickstarter"}
    snapshot = json.loads((source / "summary.json").read_text())
    paths = sorted(source.glob("pending-*.json.gz"))
    report = Counter()
    pending = []
    seen = set()
    for path in paths:
        for row in json.loads(gzip.decompress(path.read_bytes())):
            project, year, member, line, chars, why = row
            if project in seen:
                raise ValueError(f"Duplicated native ID in input cursor: {project}")
            seen.add(project)
            if project in reviewed:
                entry = snapshot["by_launch_year"][str(year)]
                entry["resolved_current"] = entry.get("resolved_current", 0) + 1
                entry[why] -= 1
                snapshot["resolved_unique"] += 1
                snapshot["unresolved_unique"] -= 1
                snapshot["unresolved_by_reason"][why] -= 1
            else:
                pending.append(row)
                report[why] += 1
    assert sum(report.values()) == snapshot["unresolved_unique"]
    assert snapshot["resolved_unique"] + snapshot["unresolved_unique"] == snapshot["unique_archived_in_agreed_period"]
    assert dict(report) == {key:value for key,value in snapshot["unresolved_by_reason"].items() if value}
    destination.mkdir(parents=True, exist_ok=True)
    batch_size=5400
    parts=[]
    member_names=sorted(snapshot["verified_shards"])
    reason_names=sorted(report)
    member_ix={name:index for index,name in enumerate(member_names)}
    reason_ix={name:index for index,name in enumerate(reason_names)}
    for index,start in enumerate(range(0,len(pending),batch_size),1):
        rows=pending[start:start+batch_size]
        start_year,end_year=rows[0][1],rows[-1][1]
        block=[[key,year,member_ix[member],line,chars,reason_ix[why]] for key,year,member,line,chars,why in rows]
        b=gzip.compress(json.dumps(block,separators=(",",":")).encode(),mtime=0)
        name=f"february-2026-native-open-part-{index:02}.json.gz"
        (destination/name).write_bytes(b)
        parts.append({"filename":name,"count":len(rows),"start_year_utc":start_year,
                      "end_year_utc":end_year,"sha256":hashlib.sha256(b).hexdigest(),"bytes":len(b)})
    snapshot["pending_record_fields"]=["native_id","utc_year","archive_member_index","physical_csv_line","creator_pitch_character_count","reason_index"]
    snapshot["cursor_dictionary"]={"archive_members":member_names,"reasons":reason_names}
    snapshot["pending_parts"]=parts
    (destination/"source-and-queue.json").write_text(json.dumps(snapshot,ensure_ascii=False))
    print(snapshot["resolved_unique"],snapshot["unresolved_unique"],len(parts))


if __name__ == "__main__":
    main(*(Path(x) for x in sys.argv[1:]))
