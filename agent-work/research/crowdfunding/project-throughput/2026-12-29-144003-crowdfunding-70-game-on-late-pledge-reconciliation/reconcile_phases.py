"""Conservatively recover original launch identities and adjudicate only verified offers."""
import argparse
import base64
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from unicodedata import combining, normalize

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--preview",action="store_true")
args=parser.parse_args()
root=Path(__file__).parent
before=root.parent/"batch128"
previous=root.parent/"batch130"

def load(path):
    return json.loads(path.read_bytes())
def rawpack(path):
    return gzip.decompress(base64.b64decode(path.read_bytes()))
def lines(path):
    return [json.loads(row) for row in path.read_text().splitlines()]
def pack(name, content):
    payload=json.dumps(content,ensure_ascii=False).encode()
    (root/name).write_bytes(base64.b64encode(gzip.compress(payload,mtime=0))+b"\n")
def dump(name,content):
    (root/name).write_text(json.dumps(content,ensure_ascii=False,indent=2)+"\n")
def norm(s):
    return " ".join("".join(c for c in normalize("NFKD",str(s or "").casefold().replace("’","'")) if not combining(c)).split())
def key(s):
    return " ".join(re.findall(r"\w+",norm(s)))
def alias_title(title):
    t=re.sub(r"\b(?:late[ -]?pledge|pledge[ -]?manager|precommande|crowdfunding|late[ -]?peldge|rattrapage|financement participatif)\b","",norm(title))
    return key(t)

CAT=before/"catalogue-native-rows.json.gz.b64"
HIST=before/"history-audit.json"
POP=before/"population-additions.ndjson.gz.b64"
CURSOR=previous/"late-pledge-cursor.json.gz.b64"
PRIOR=previous/"decisions-omitted-originals.ndjson"
saved=json.loads(rawpack(CURSOR))["phase_filter_cursor"]
assert len(saved)==len({r["id"] for r in saved})==269
before_cat=json.loads(rawpack(CAT))
known_ids={int(r["id"]) for r in before_cat}|{int(i) for i in load(HIST)["raw_credit_refs"]}|{r["native_id"] for r in lines(PRIOR)}
assert not known_ids & {int(x["id"]) for x in saved}
possible_alias=defaultdict(set)
by_creator=defaultdict(list)
previous_inventory=before_cat+saved+[
    {"id":r["native_id"],"name":r["title"],"creator":"Antre Monde Éditions" if r["native_id"]==2481 else "La Loutre Rôliste"}
    for r in lines(PRIOR)
]
for row in previous_inventory:
    i=int(row["id"])
    title=alias_title(row["name"])
    creator=key(row.get("creator"))
    if title:
        possible_alias[title].add(i)
    if creator and title:
        by_creator[creator].append((i,title))

phase_mark=re.compile(r"\b(?:late[ -]?pledge|late[ -]?peldge|pledge[ -]?manager|"
    r"rattrapage|reouverture|relaunch|restlager|nachbestellung|nachdruck|kampagne geschlossen|"
    r"seconde chance|erneut vorbestellen|sur kickstarter|on kickstarter)\b")
# "Late pledge" is expected in the site chrome and often in the subtitle.
# It is decisive for a standalone site listing only when tied to an original campaign elsewhere.
page_crosslink=re.compile(r"(?:campagne initiale|premiere campagne|cette campagne|ursprungliche kampagne|"
    r"original campaign|rejoindre la campagne|sur kickstarter|on kickstarter)")
launches={row["native_id"]:row for row in load(root/"launch-evidence.json")}
external_phase=re.compile(r"prior kickstarter backers|welcome to the pledge manager|r[ée]ouverture",re.I)
manual={}
with (root/"manual-evidence.tsv").open() as f:
    for row in csv.reader(f,delimiter="\t"):
        ident,label,subject,proof=row
        ident=int(ident)
        assert ident not in manual
        manual[ident]=(label,norm(subject),norm(proof))
regional={row["native_id"]:row for row in load(root/"regional-evidence.json")}
body_rows=[]
population=[]
decisions=[]
retained=[]
unmatched_manual=set(manual)
notes=[]
for listing in saved:
    i=int(listing["id"])
    path=root/"project-pages"/f"{i}.json"
    if not path.exists():
        retained.append(dict(listing,status="source_not_reached"))
        continue
    r=load(path)
    body=r.get("paragraphs",[])
    title=alias_title(r["title"])
    variants=possible_alias[title]-{i}
    same_creator=by_creator[key(r["creator"])]
    # Guard explicit extensions of the title for this same creator.
    related={ident for ident,other in same_creator if ident!=i and len(other)>=16 and
                (title.endswith(" "+other) or title.startswith(other+" ") or
                 other.startswith(title+" ") and len(title)>=16)}
    phase_display_date=r.get("launch_utc")
    launch=launches.get(i)
    date=launch["launch_utc"] if launch else None
    if launch and launch.get("page_witness"):
        assert any(norm(launch["page_witness"]) in norm(paragraph) for paragraph in body),i
    known_phase=r.get("phase")=="late-pledge" and r.get("outcome") in {"closed","active","canceled"}
    source_funds=r.get("original_collection_amount")
    if not (r.get("status")==200 and r.get("body_sha256") and known_phase and phase_display_date and
            key(r.get("observed_title")) in {key(r["title"]),key(r["title"]+" "+r["creator"])}):
        status="native_identity_or_phase_not_confirmed"
    elif i==438 or external_phase.search(r["pitch"]):
        status="mixed_or_external_original_listing"
    elif date and date>="2026-12-04":
        status="after_cutoff_or_late_phase_start"
    elif (date or phase_display_date)<="2020-01-19T12:29:28+00:00":
        status="possible_overlap_with_historical_seed"
    elif not source_funds:
        status="initial_funding_not_separately_exposed"
    elif variants or related:
        status="possible_same_project_with_other_native_id"
    elif phase_mark.search(norm(r["title"])) or (r["first_party_ids"] and any(page_crosslink.search(norm(x)) for x in body[:20])):
        status="title_or_author_link_indicates_separate_secondary_listing"
    elif date is None:
        status="dated_original_launch_not_verified"
    else:
        status="unresolved_scope"
        proof=dict(platform="Game On Tabletop",native_id=i,title=r["title"],canonical_url=r["source_url"],
            creator=r["creator"],launch_utc=date,phase_display_start_utc=phase_display_date,visible_phase=r["phase"],observed_page_state=r["outcome"],
            authoritative_source_body_sha256=r["body_sha256"],original_collection_amount=source_funds,
            late_pledge_amount=r["current_late_pledge_amount"],currency=r["currency"],
            display_count_combined_original_late_pledge=r["visible_campaign_total"],
            original_only_sponsorships=None,
            original_stage_evidence=launch,
            funding_excerpt=r["funding_excerpt"])
        population.append(proof)
        fields=[("title",0,r["title"]),("catalogue_pitch",0,r["pitch"])]
        fields.extend(("author_story",j,x) for j,x in enumerate(body,1))
        fields.extend(("rewards",j,x) for j,x in enumerate(r["rewards"],1))
        if i in manual:
            label,subject,proof_text=manual[i]
            pairs=[(a,b) for a in fields for b in fields if a!=b and a[2]!=b[2] and
                   subject in norm(a[2]) and proof_text in norm(b[2])]
            if pairs:
                unmatched_manual.discard(i)
                a,b=pairs[0]
                witness=lambda f:dict(field=f[0],paragraph_1based=f[1],excerpt=f[2][:250])
                decisions.append(dict(proof,verdict="excluded",scope_rule=label,
                                      author_offer=witness(a),author_corroboration=witness(b)))
                status="reviewed"
        if i in regional and regional[i].get("verified_qualified"):
            assert status!="reviewed"
            decisions.append(dict(proof,verdict="included",regional_evidence=regional[i]))
            status="reviewed"
    if status!="reviewed":
        retained.append(dict(listing,status=status,native_id=i,source_url=r["source_url"],possible_alias_ids=sorted(variants|related),
                             date=date,phase_display_start_utc=phase_display_date,first_party_ids=r.get("first_party_ids",[])))
    notes.append((i,status,date,r.get("original_collection_amount"),r["title"],r["pitch"]))
    body_rows.append(dict(native_id=i,source_url=r["source_url"],status=status,sha256=r.get("body_sha256")))

assert len({r["native_id"] for r in population})==len(population)
assert not {r["native_id"] for r in population}&known_ids
assert {r["native_id"] for r in decisions}<={r["native_id"] for r in population}
if args.preview:
    for row in notes:
        print(*(str(x).replace("\t"," ").replace("\n"," ") for x in row),sep="\t")
    print("counts",len(population),len(decisions),len(retained),Counter(x[1] for x in notes), "missed",sorted(unmatched_manual),file=__import__("sys").stderr)
    raise SystemExit
assert not unmatched_manual,unmatched_manual
for serial in range(0,len(decisions),35):
    (root/f"decisions-{serial:04d}.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in decisions[serial:serial+35]))
pack("population-originals.json.gz.b64",population)
pack("open-phases.json.gz.b64",retained)
pack("source-receipts.json.gz.b64",body_rows)
pack("source-basis.json.gz.b64", [load(root/"project-pages"/f"{row['native_id']}.json") for row in population])
dump("population-update.json",dict(platform="Game On Tabletop",previous_minimum=610,new_minimum=610+len(population),
     new_known=len(population),new_reviewed=len(decisions),secondary_phase_queue=len(saved),reviewed_scope=len(decisions),
     open=len(retained),by_year=dict(Counter(r["launch_utc"][:4] for r in population)),
     identity_rows="population-originals.json.gz.b64",
     status_counts=dict(Counter(x[1] for x in notes)),
     known_guard={"refs":[str(f.relative_to(root.parent)) for f in [CAT,HIST,POP,CURSOR,PRIOR]],
                  "sha256":{str(f.relative_to(root.parent)):sha256(f.read_bytes()).hexdigest() for f in [CAT,HIST,POP,CURSOR,PRIOR]}}))
print(len(population),len(decisions),len(retained))
