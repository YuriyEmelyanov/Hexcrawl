"""Index source rows and detect changes between complete Web Robots snapshots."""
import argparse
from collections import Counter
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import sqlite3

parser=argparse.ArgumentParser()
parser.add_argument("database", type=Path)
parser.add_argument("archives", type=Path, nargs="+")
args=parser.parse_args()
db=sqlite3.connect(args.database)
db.execute("""create table if not exists listing (
  native_id integer not null, launched integer not null, state text not null,
  route text not null, source text not null, line integer not null, title text not null,
  pitch text not null, profile_title text, profile_pitch text, creator_id integer,
  category text, primary key (source, line)
)""")
for archive in args.archives:
    with archive.open("rb") as f:
        digest=file_digest(f,"sha256").hexdigest()
    counts=Counter()
    to_add=[]
    with gzip.open(archive,"rt",encoding="utf-8") as lines:
        for i,line in enumerate(lines,1):
            counts["source_rows"]+=1
            r=json.loads(line)["data"]
            launched=r.get("launched_at") or 0
            if (r.get("state") not in {"successful","failed","canceled","suspended","live"}
                    or not 1262304000<=launched<1796342400 or r.get("is_launched") is False
                    or r.get("prelaunch_activated") is True and not r.get("deadline")):
                counts["not_proven_launch_in_scope"]+=1
                continue
            url=(r.get("urls") or {}).get("web",{}).get("project") or r.get("source_url") or ""
            route=url.split("?")[0].split("#")[0].rstrip("/")
            if not route.startswith(("https://www.kickstarter.com/projects/","http://www.kickstarter.com/projects/","https://kickstarter.com/projects/")):
                counts["invalid_native_project_route"]+=1
                continue
            route=route.split("/projects/")[1].removesuffix("/description")
            if route.count("/")!=1:
                counts["invalid_native_project_route"]+=1
                continue
            pr=r.get("profile") or {}
            if pr.get("project_id")!=r["id"]:
                pr={}
            to_add.append((r["id"],launched,r["state"],route,archive.name,i,r.get("name") or "",r.get("blurb") or "",pr.get("name"),pr.get("blurb"),(r.get("creator") or {}).get("id"),(r.get("category") or {}).get("name")))
            if len(to_add)==25000:
                db.executemany("insert or ignore into listing values (?,?,?,?,?,?,?,?,?,?,?,?)",to_add)
                to_add.clear()
    db.executemany("insert or ignore into listing values (?,?,?,?,?,?,?,?,?,?,?,?)",to_add)
    db.commit()
    print(json.dumps({"archive":archive.name,"sha256":digest,"bytes":archive.stat().st_size,"counts":counts}))
db.execute("create index if not exists listing_by_native on listing(native_id)")
db.execute("create index if not exists listing_by_route on listing(route)")
db.commit()
for row in db.execute("select source,count(*),count(distinct native_id) from listing group by source"):
    print(row)
