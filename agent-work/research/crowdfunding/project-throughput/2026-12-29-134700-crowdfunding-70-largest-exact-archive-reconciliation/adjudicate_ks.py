"""Reproduce the exact Kickstarter reward adjudications using the previous held IDs."""
import csv
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import urlsplit

root=Path(__file__).parent
before=root.parent/"batch120"
def load(path):
    return json.loads(path.read_bytes())
def stream(path):
    return [json.loads(line) for line in path.read_text().splitlines()]
def route(url):
    return urlsplit(url).path.lower().rstrip("/").removesuffix("/description").partition("/projects/")[2]
def key(title):
    return " ".join(re.findall(r"\w+",re.sub(r"\b(?:relaunch\w*|cancelled|canceled|suspended)\b","",title.casefold())))
def write(name,value):
    (root/name).write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n")

open_rows={r["native_id"]:r for r in load(before/"open-status.json")}
native_cursor=load(before/"next-native-ids.json")
prior_credit=set(load(before/"credited-ids.json"))|set(load(before/"supplemental-exclusion-ids.json"))
assert len(open_rows)==len(native_cursor)==257
q={r["native_id"]:r for r in stream(before/"queue.ndjson")}
first_party={r["native_id"]:r for r in stream(before/"campaign-rewards.ndjson")}
observed=set(load(root.parent/"batch70/observed-base-set.json"))
records=[]
with (root/"manual-ks.tsv").open() as handle, sqlite3.connect(root.parent/"batch70/webrobots.sqlite") as db:
    for native,rule,reward_id,locator,evidence,third_party in csv.reader(handle,delimiter="\t"):
        native=int(native)
        assert native in observed and native not in prior_credit
        assert open_rows[native]["reason"]=="insufficient_scope_evidence"
        row=q[native]
        source=first_party[native]
        assert source["http_status"]==200 and source["page_native_id"]==native
        assert datetime.fromisoformat(row["launch_utc"]).timestamp()==source["launched_at_unix"]
        assert row["launch_utc"][:10]<"2026-12-04"
        assert route(row["canonical_url"])==route(source["source_url"])
        assert key(row["title"])==key(source["page_name"])
        related=db.execute("select distinct native_id,title,route from listing where route=? collate nocase or title=? collate nocase",
                           (route(row["canonical_url"]),row["title"])).fetchall()
        assert {rec[0] for rec in related} <= {native}
        reward=next(r for r in source["rewards"] if r["id"]==int(reward_id))
        assert locator.casefold() in " ".join(reward["description"].split()).casefold()
        records.append(dict(platform="Kickstarter",native_id=native,title=row["title"],launch_utc=row["launch_utc"],
          canonical_url=row["canonical_url"],outcome=source["page_state"],verdict="excluded",scope_rule=rule,scope_evidence=evidence,
          source_archive=row["archive_ref"],source_url=source["source_url"],source_sha256=source["source_sha256"],
          author_pitch=row["pitch"],reward_native_id=reward["id"],reward_excerpt=locator,
          corroborating_url=third_party or None))
assert len(records)==len({r["native_id"] for r in records})
ids={r["native_id"] for r in records}
assert not ids & {799624372,156444974,1848758095}
(root/"decisions-0000.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in records))
write("credited-ids.json",sorted(ids))
write("next-native-ids.json",[r for r in native_cursor if r[0] not in ids])
write("open-status.json",[r for i,r in open_rows.items() if i not in ids])
write("merge-audit.json",{"known_delta":0,"cursor_before":len(open_rows),"added":len(ids),"cursor_after":len(open_rows)-len(ids),
                        "source_inputs":{str(p.relative_to(root.parent)):hashlib.sha256(p.read_bytes()).hexdigest()
                                         for p in (before/"queue.ndjson",before/"open-status.json",before/"campaign-rewards.ndjson",before/"next-native-ids.json")}})
