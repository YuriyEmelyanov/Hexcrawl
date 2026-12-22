"""Reconcile the archived technology sample against original dated Kickstarter rows."""
from collections import defaultdict, Counter
import csv
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import hashlib
from importlib import import_module
from io import BytesIO, StringIO
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlsplit
from zipfile import ZipFile
from openpyxl import load_workbook

here=Path(__file__).parent
base=import_module("2257_kickstarter_specific_pitch")
source="https://doi.org/10.17632/yv429t5h6r.1"
guard=re.compile(r"\b(?:hex\w*|table[ -]top|gaming|games?|RPG|role.play\w*|D&D|map\w*|virtual tabletop|dungeon\w*)\b",re.I)

def normalize(text):
    return " ".join(unicodedata.normalize("NFKC",text).casefold().split())

def num(n):
    try:
        return Decimal(re.sub(r"[, $]","",str(n)))
    except InvalidOperation:
        return None

campaigns=defaultdict(list)
rewards=defaultdict(list)
archive=Path(sys.argv[1])
with ZipFile(archive) as z:
    for m in z.namelist():
        if "502 " not in m and "Description of rewards for" not in m:
            continue
        w=load_workbook(BytesIO(z.read(m)),read_only=True,data_only=True)
        s=w.worksheets[0]
        for i,row in enumerate(s.values,1):
            if i==1 or not row[0] or not isinstance(row[0],str):
                continue
            t=normalize(row[0])
            if "Description of rewards for" in m:
                for column,pitch in enumerate(row[2:4],3):
                    if pitch and isinstance(pitch,str) and len(pitch.strip())>=15:
                        rewards[t].append((m,s.title,i,column,pitch.strip()))
            else:
                status="failed" if "502 failed" in m else "successful"
                goal=num(row[1] if status=="failed" else row[2])
                if goal is not None:
                    campaigns[t].append((m,s.title,i,status,goal))

csv.field_size_limit(3<<20)
found=defaultdict(dict)
native_collisions=defaultdict(set)
metrics=Counter()
prefix="https://github.com/dacobri/Kickstarter_ML/blob/f16521784bbfde2a1ef6c947e4a2c833cc55ec6a/"
for path,bytes_expected,digest in json.loads((here/"dacobri-tree.json").read_text()):
    filename=here/Path(path).name
    if not filename.is_file():
        continue
    raw=filename.read_bytes()
    if len(raw)!=bytes_expected or hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest()!=digest:
        metrics["non_original_shards"]+=1
        continue
    metrics["verified_shards"]+=1
    r=csv.DictReader(StringIO(raw.decode("utf-8-sig"),newline=""))
    for row in r:
        title=row.get("name") or ""
        if not title or (t:=normalize(title)) not in campaigns:
            continue
        metrics["matched_native_title"]+=1
        try:
            nid=int(row["id"])
            dt=datetime.fromtimestamp(int(row["launched_at"]), timezone.utc)
            u=urlsplit(json.loads(row["urls"])["web"]["project"])
            url=f"https://www.kickstarter.com{u.path.rstrip('/')}"
            goal=num(row["goal"])
        except (ValueError,TypeError,KeyError,OverflowError,UnicodeError):
            continue
        native_collisions[t].add(nid)
        if not 2010<=dt.year<=2020 or not u.path.startswith("/projects/") or u.hostname not in ("www.kickstarter.com","kickstarter.com") or row["currency"]!="USD":
            continue
        selected=[m for m in campaigns[t] if m[3]==row["state"] and m[4]==goal]
        if len(selected)!=1:
            continue
        m,sheet,n,status,_=selected[0]
        rowid=nid,dt.isoformat(),url
        found[t].setdefault(rowid,dict(platform="Kickstarter",native_id=nid,launch_year=dt.year,launch_utc=dt.isoformat(),
           canonical_url=url,title=title,outcome_as_reported=status,pitch=row["blurb"],
           source_url=f"{prefix}{path}#L{r.line_num}",source_locator={"physical_last_csv_line":r.line_num,
           "archive_member":path,"archive_blob_git_sha":digest},
           matched_sample={"link":source,"workbook":m,"sheet":sheet,"row":n,"funding_target_usd":str(goal)},
           reward_observations=rewards[t]))
keys=base.excluded_keys()
for p in ("r4-specific-pitch-candidates.json","r5-kickstarter-purpose-candidates.json","r5-kickstarter-localized-candidates.json"):
    keys.update(x["native_id"] for x in json.loads((here/p).read_text()))
left=[]
for t,options in found.items():
    if len(options)!=1 or len(native_collisions[t])!=1:
        metrics["unresolved_extra_title_matches"]+=1
        continue
    row=next(iter(options.values()))
    metrics["unique_join"]+=1
    if row["native_id"] in keys:
        metrics["prior_closed_or_held_source_queue"]+=1
        continue
    row["protected_scope"]=bool(guard.search(row["title"]+" "+row["pitch"]+" "+" ".join(q[-1] for q in row["reward_observations"])))
    left.append(row)
metrics["still_open"]=len(left);metrics["still_open_with_rewards"]=sum(bool(r["reward_observations"]) for r in left)
(here/"r5-mendeley-technology-open.json").write_text(json.dumps(left,ensure_ascii=False))
print(json.dumps({"statistics":metrics,"title_rows":sum(map(len,campaigns.values())),"distinct_titles":len(campaigns),"titles_with_rewards":len(rewards)},ensure_ascii=False))
