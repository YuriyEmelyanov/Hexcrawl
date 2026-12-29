"""List open first-party decision evidence with stable narrative and budget offsets."""

import argparse
import json
from pathlib import Path
import re
from screen import norm

root=Path(__file__).parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("filter",help="Filter by plain normalized text or a regular expression")
parser.add_argument("--limit",type=int,default=80)
parser.add_argument("--mixed",action="store_true")
parser.add_argument("--after",type=int,default=0)
args=parser.parse_args()
pattern=re.compile(args.filter)
holds=dict(json.loads((root/"fresh-hold-reasons.json").read_text()))
mode="tabletop_game_or_mixed" if args.mixed else "explicit_funded_output_needs_review"
aim=re.compile(r"\b(?:projet|budget|livre|roman|manga|film|atelier|financ\w*|precommand\w*|imprim\w*|material|mat[ee]riel|association|acheter|achat|edition|ouvrage|tirage|contribution|album|concert|deplacement|lieu|realiser|creation|production|contribu\w*|objectif|mon|notre)\b")
def simplify(value,max_chars=66):
    return " ".join(str(value).split())[:max_chars]
def choose(paras,base):
    rows=[]
    for i, t in enumerate(paras):
        score=len(set(aim.findall(norm(t))))+bool(pattern.search(norm(t)))*2
        if not (20<=len(t)<=1800):
            score-=2
        rows.append((score-i/24,i+base,t))
    if not rows:return None,""
    _,i,t=max(rows)
    return i,simplify(t,87)
r=[]
for line in (root/"captures-snapshot.ndjson").open():
    row=json.loads(line)
    n=row["native_id"]
    if n not in holds or holds[n]!=mode or n<=args.after:
        continue
    f=row["fields"]
    body=f["description"]["paragraphs"]
    budget=f["description_funding"]["paragraphs"]
    rewards=[str(x) for x in row["reward_titles"] if x]
    fields=[row["title"],row["pitch"],*body[:15],*budget[:10],*rewards]
    if not pattern.search(norm(" ".join(fields))):
        continue
    j,story=choose(body,1)
    k,cost=choose(budget,0)
    ranks=[len(set(aim.findall(norm(text)))) for text in fields[2:]]
    score=2*bool(pattern.search(norm(" ".join(fields[:2]))))+3*bool(pattern.search(norm(" ".join(rewards))))
    score+=2*(sum(ranks)>0)
    evidence=simplify(" | ".join(rewards[:6]),100)
    r.append((score,n,j,k,simplify(row["title"],48),simplify(row["pitch"],72),story,cost,evidence))
for _,i,j,k,title,pitch,story,cost,reward in sorted(r,key=lambda row:(-row[0],row[1]))[:args.limit]:
    print(i,j or 0,-1 if k is None else k,title,pitch,story,cost,reward,sep="\t")
