"""Analyze direct full creator bodies from exact unresolved native Ulule launches."""
import argparse
import base64
import csv
from collections import Counter,defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from unicodedata import normalize, combining
from urllib.parse import urlsplit
from financed_objects import VETO
from deliverable_witness import term_locators
from stated_purpose_scope import detect_stated_purpose
from deliverable_pairs import detect_pairs as detect_offers
from international_scope import detect_international

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--preview",action="store_true")
args=parser.parse_args()
root=Path(__file__).parent
repo=root.parent
def load(p):
    return json.loads(p.read_bytes())
def put(name,value):
    (root/name).write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n")
def read_holds(p):
    return dict(json.loads(gzip.decompress(base64.b64decode(p.read_bytes()))))
def n(s):
    return " ".join("".join(c for c in normalize("NFKD",str(s or "").lower().replace("’","'")) if not combining(c)).split())
def word(s):
    return re.compile(r"\b(?:"+s+r")\b",re.I)
def title(s):
    return " ".join(re.findall(r"\w+",n(s)))
def route(s):
    return urlsplit(s or "").path.strip("/").casefold()
def normalized_route(s):
    return re.sub(r"[-_/][0-9]{1,3}$","",route(s))
def quote(s, token=""):
    at=n(s).find(token) if token else 0
    return " ".join(s[max(at-24,0):].split()[:16])

baseline=repo/"batch129/open-status.json.gz.b64"
open_rows=read_holds(baseline)
assert len(open_rows)==3274
cohort={k for k,v in open_rows.items() if v=="unresolved_original_creator_scope"}
assert len(cohort)==2574
refs=[repo/f"batch{x}/reward-captures.ndjson" for x in (97,98)]
captures={}
for path in refs:
    for row in map(json.loads,path.open()):
        i=row["native_id"]
        if i not in cohort:continue
        assert i not in captures
        captures[i]=row
assert len(captures)==len(cohort)
population={}
titles=defaultdict(set)
pitches=defaultdict(set)
routes=defaultdict(set)
with gzip.open(repo/"batch73/population-rebuilt.ndjson.gz","rt") as source:
    for row in map(json.loads,source):
        i=row["native_id"]
        population[i]=row
        a,b,c=title(row["title"]),title(row["pitch"]),normalized_route(row["canonical_url"])
        if len(a)>=9:titles[a].add(i)
        if len(b)>=52:pitches[b].add(i)
        if c:routes[c].add(i)
known=set(load(repo/"batch73/population-credit-raw.json"))
for x in (100,103,105,106,109,112,118,119,122,123,124,126,129):
    known.update(load(repo/f"batch{x}/credited-ids.json"))
known.update(load(repo/"batch103/prior-cohort-credits.json"))
assert len(known)==55074
assert not cohort & known
assert cohort <= population.keys()

REL=word(
    r"deuxieme campagne|seconde campagne|reprise de la campagne|campagne precedente|"
    r"nouvelle tentative|relance de la campagne|premiere campagne (?:ulule|kickstarter)|"
    r"late pledge|reboot|r[eé]edition|reimpression|nouveau tirage|republishing|prolongations?|en prolongeant|prolongation de la collecte|"
    r"kickstarter|backerkit|gamefound|boomstarter"
)
manual_holds=json.loads((root/"specific-holds.json").read_text())
automatic_verified=set(load(root/"reviewed-automatic-ids.json"))
manual_verified={}
with (root/"manual-evidence.tsv").open() as f:
    for row in csv.reader(f,delimiter="\t"):
        ident,label,subject,proof=row
        assert int(ident) not in manual_verified
        manual_verified[int(ident)]=(label,n(subject),n(proof))

def manual_loc(ident,body,loc):
    label,subject,proof=manual_verified[ident]
    pair=[(i,j) for i,a in enumerate(body) for j,b in enumerate(body) if i!=j and a!=b and subject in a and proof in b]
    if not pair:
        return None
    # Prefer authored project description and exact reward wording over contextual mentions.
    first,second=min(pair,key=lambda p:(0 if loc[p[0]][0] in ("title","subtitle","description_funding") else 1,p[0],p[1]))
    return label,first,second

decisions=[]
receipts=[]
candidate_rows=[]
for ident in sorted(cohort):
    r=captures[ident]
    archived=population[ident]
    loc=[("title",None,0,r["title"]),("subtitle",None,0,r["pitch"])]
    for key in ("description","description_funding"):
        field=r["fields"][key]
        loc += [(key,None,i,t) for i,t in enumerate(field["paragraphs"],1)]
    for reward in r["reward_details"]:
        loc += [("reward_title",reward["id"],i,t) for i,t in enumerate(reward["titles"],1)]
        loc += [("reward_description",reward["id"],i,t) for i,t in enumerate(reward["paragraphs"],1)]
    body=[n(t) for *_,t in loc]
    qualifying=bool(r.get("finished") and r.get("http_status")==200 and r.get("launch_utc") and
        r["launch_utc"][:10]==archived["launch_utc"][:10] and route(r["canonical_url"])==route(archived["canonical_url"]) and
        title(r["title"])==title(archived["title"]))
    other=(titles[title(archived["title"])]|pitches[title(archived["pitch"])]|routes[normalized_route(archived["canonical_url"])])-{ident}
    reason="unresolved_original_creator_scope"
    if not qualifying:
        reason="original_identity_or_outcome_conflict"
    elif str(ident) in manual_holds:
        reason=manual_holds[str(ident)]
    elif other:
        reason="possible_alias_with_"+"_".join(map(str,sorted(other)))
    elif REL.search(" ".join(body)):
        reason="possible_cross_platform_or_relaunch"
    else:
        matches=manual_loc(ident,body,loc) if ident in manual_verified else (detect_offers(loc,body) if args.preview or ident in automatic_verified else None)
        if matches:
            label,first,second=matches
            def witness(c):
                f,reward,i,s=loc[c]
                return dict(field=f,reward_native_id=reward,paragraph_1based=i or None,excerpt=s[:220])
            decisions.append(dict(platform="Ulule",native_id=ident,canonical_url=r["canonical_url"],title=r["title"],
                launch_utc=r["launch_utc"],platform_outcome="cancelled" if r["is_cancelled"] else "funded" if r["goal_raised"] else "below_goal",
                verdict="excluded",rule=label,scope_evidence="Le titre ou le texte décrivent l'objet de la collecte, confirmé par l'offre correspondante ou sa fabrication.",
                author_statement=witness(first),author_corroboration=witness(second),
                source_sha256=r["body_sha256"],source_url=r["source_url"]))
            del open_rows[ident]
            reason="reviewed"
        elif ident in manual_verified:
            reason="manual_locator_not_reproducible"
        else:
            candidate_rows.append((ident,r["title"],r["pitch"], [s[:130] for f,_,_,s in loc if f in {"description_funding","reward_title"}][:5]))
    if ident in open_rows:
        open_rows[ident]=reason
    receipts.append(dict(native_id=ident,source_url=r["source_url"],source_sha256=r["body_sha256"],sufficient_identity=qualifying,status=reason))
if args.preview:
    for item in candidate_rows:
        print(*(str(x).replace("\t"," ").replace("\n"," ") for x in item),sep="\t")
    print("DECISIONS",len(decisions),dict(Counter(r["rule"] for r in decisions)))
    for row in decisions:
        print("D",row["native_id"],row["rule"],row["title"],row["author_statement"]["excerpt"],row["author_corroboration"]["excerpt"],sep="\t")
    raise SystemExit
assert len({r["native_id"] for r in decisions})==len(decisions)==3274-len(open_rows)
assert not known & {r["native_id"] for r in decisions}
assert len({route(r["canonical_url"]) for r in decisions})==len(decisions)
for f in root.glob("decisions-*.ndjson"):
    f.unlink()
for offset in range(0,len(decisions),48):
    (root/f"decisions-{offset:04d}.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in decisions[offset:offset+48]))
def packed(name,raw):
    (root/name).write_bytes(base64.b64encode(gzip.compress(raw,mtime=0))+b"\n")
packed("open-status.json.gz.b64",json.dumps(sorted(open_rows.items()),ensure_ascii=False).encode())
for start in range(0,len(receipts),400):
    packed(f"original-receipts-{start:04d}.ndjson.gz.b64","".join(json.dumps(r,ensure_ascii=False)+"\n" for r in receipts[start:start+400]).encode())
put("credited-ids.json",sorted(r["native_id"] for r in decisions))
put("merge-audit.json",dict(eligible_frontier=3274,original_creator_offers_examined=2574,reviewed=len(decisions),unresolved=len(open_rows),
    by_verdict=dict(Counter(r["verdict"] for r in decisions)),by_rule=dict(Counter(r["rule"] for r in decisions)),
    prior_exact_credited_ulule=len(known),recorded_prior_ulule=len(known)+8,overlap_with_prior_credit=0,
    inherited_eight_credit_exclusion="Seven legacy URL witnesses and one early anonymous count remain excluded by the inherited named frontier.",
    input_sha256={str(x.relative_to(repo)):sha256(x.read_bytes()).hexdigest() for x in (*refs,baseline)},
    examined_dispositions=dict(Counter(r["status"] for r in receipts))))
print(len(decisions),len(open_rows))
