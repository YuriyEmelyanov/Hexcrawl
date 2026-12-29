"""Reconcile Boomstarter known below-goal campaigns and candidate archive routes."""
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path
import re
from urllib.parse import urlsplit
from native_archive import route

root=Path(__file__).parent
repo=root.parent
sources=root/"source"
def stream(p):
    op=gzip.open if p.suffix==".gz" else open
    with op(p,"rt") as source:
        for line in source:
            if line.strip():
                yield json.loads(line)

def normal(s):
    return " ".join(re.sub(r"\b(?:отмен[её]н\w*|перезапуск|canceled|cancelled)\b"," ",s.casefold().replace("ё","е")).split())

population={}
for source in sorted(sources.glob("*disjoint-below-goal-launches-*.ndjson.gz")):
    for r in stream(source):
        i=int(r["native_id"])
        assert i not in population
        population[i]={**r, "population_source":source.name.replace("__","/")}
assert len(population)==7216,len(population)

old_other=next(sources.glob("*legacy-other-credited-native.json.gz"))
with gzip.open(old_other,"rt") as f:
    legacy=json.load(f)
credited=set(map(int,legacy.get("Boomstarter",[])))
credit_by_file={old_other.name:len(credited)}
for f in sources.glob("*credited-native-before.json"):
    q=set(json.loads(f.read_text()))
    credit_by_file[f.name]=len(q-credited)
    credited.update(q)

credited_routes=set()
all_routes=defaultdict(set)
title_routes=defaultdict(set)
for i,r in population.items():
    u=route(r.get("canonical_url") or "")
    if u:
        all_routes[u].add(i)
        title_routes[u.split("/")[0],normal(r["title"])].add(i)
local=repo/"batch70"; earlier=repo/"batch71"
ref_rows=list(sources.glob("*decisions*.ndjson*"))+list(local.glob("*boomstarter*__*decisions-*.ndjson"))
ref_rows.extend(p for p in local.glob("*hosted-boomstarter-remaining__decisions-*.ndjson"))
ref_rows.extend(local.glob("*224733*__boomstarter-exact-pitch-decisions-*.ndjson"))
ref_rows.extend(earlier.glob("boom-decisions.ndjson"))
ref_rows.extend((earlier/"boom2").glob("decisions-*.ndjson"))
for p in sorted(set(ref_rows)):
    before=len(credited)
    for r in stream(p):
        if not isinstance(r,dict) or r.get("platform","Boomstarter")!="Boomstarter":
            continue
        v=str(r.get("native_id") or "")
        if not v.isdecimal():
            continue
        i=int(v)
        credited.add(i)
        u=route(r.get("canonical_url") or "")
        if u:
            credited_routes.add(u)
            all_routes[u].add(i)
            if r.get("title"):
                title_routes[u.split("/")[0],normal(r["title"])].add(i)
    credit_by_file[p.name]=len(credited)-before

holds=list(local.glob("*221030*boomstarter-original-holds-*.ndjson.gz"))
assert len(holds)==4
candidate_counts=Counter()
queue={}
for p in holds:
    for r in stream(p):
        i=int(r["native_id"])
        u=route(r.get("canonical_url") or "")
        if u:
            all_routes[u].add(i)
            if r.get("title"):
                title_routes[u.split("/")[0],normal(r["title"])].add(i)
        if i not in population:
            candidate_counts["no_exact_membership_in_named_below_goal_population"]+=1
            continue
        if i in credited or u in credited_routes:
            candidate_counts["exact_historical_credit_or_route"]+=1
            continue
        if r.get("reason")!="independent_bounded_scope_evidence_insufficient" or not u:
            candidate_counts["alias_mixed_or_other_held_identity"]+=1
            continue
        archive=r["archive_url"]
        match=re.fullmatch(r"https://web\.archive\.org/web/(\d{14})id_/(https?://[^?#]+)",archive)
        if not match or match[1][:8]>"20261203":
            candidate_counts["unsafe_or_out_of_scope_archive"]+=1
            continue
        original=match[2]
        if not route(original) or urlsplit(original).username or urlsplit(original).password:
            candidate_counts["invalid_project_route"]+=1
            continue
        if i in queue:
            raise SystemExit(f"Duplicate eligible native ID {i}")
        k=population[i]
        queue[i]={"native_id":i,"title":r["title"],"source_url":archive,"canonical_url":r["canonical_url"],
                  "route":route(original),"capture":match[1],"original_url":original,
                  "expected_route":u,"previous_source_sha256":r["source_sha256"],
                  "population_source":k["population_source"],"population_url":k["archive_url"],
                  "end_witness":k.get("timer_text",[]),"population_outcome":k.get("outcome_evidence"),"population_launch_proof":k.get("positive_launch_witness"),
                  "hold_source":p.name.split("__",1)[1].replace("__","/") if "__" in p.name else p.name}
excluded=set().union(*(v for v in (*all_routes.values(),*title_routes.values()) if len(v)>1))
for i in queue.keys()&excluded:
    del queue[i]
    candidate_counts["conflicting_title_or_route_across_all_sources"]+=1
priority_re=re.compile(r"\b(настольн\w*\s+(?:игр\w*|ролев\w*)|ролевая\s+игра|карт\w*\s+мир\w*|гекскро\w*|hex\w*|rpg|картограф\w*)",re.I)
assert len(credited)==5333,len(credited)
rank=sorted(queue.values(),key=lambda r:(not bool(priority_re.search(r["title"])),r["native_id"]))
for pos,r in enumerate(rank,1):
    r["queue_position"]=pos
assert not set(queue)&credited
assert len({r["route"] for r in rank})==len(rank)
(root/"queue.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rank))
(root/"credit-ids.json").write_text(json.dumps(sorted(credited))+"\n")
(root/"queue-analysis.json").write_text(json.dumps({
 "named_known_campaigns":len(population),"known_reviewed_stated":5333,"exact_guard":len(credited),
 "guard_inside_named_population":len(credited&population.keys()),"queue":len(rank),"exclusions":candidate_counts,
 "sources":credit_by_file,
},indent=2,ensure_ascii=False)+"\n")
print(len(rank),len(credited),len(credited&population.keys()),candidate_counts)
