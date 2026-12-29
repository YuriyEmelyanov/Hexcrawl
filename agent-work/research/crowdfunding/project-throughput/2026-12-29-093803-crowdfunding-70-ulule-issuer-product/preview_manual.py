"""List concise original paragraphs for human verification."""
import json,re
from pathlib import Path
from screen import norm
root=Path(__file__).parent
seen={json.loads(l)["native_id"] for l in (root/"decisions.ndjson").open()}
p=re.compile(r"\b(dvd|vinyle|album|concert|savon|librairie|cd|roman|livre|projection|tome|manga|affiche|boisson|remerciement|biere|coton|montage|salle|peinture|poterie|theatre|cdrom|telechargement|fauteuil|denrees|location|taille|dons?|impression|camera|adhesion|publication)\b")
blocked=re.compile(r"\b(jeu[x]? de (?:role|societe)|jdr|rollenspiel|rpg|kickstarter|jeu[x]? video|cartes? de region|tabletop|gamebook|figurines?)\b")
rows=[]
for l in (root/"reward-captures.ndjson").open():
 r=json.loads(l)
 if r["native_id"] in seen:continue
 title=r["title"]
 anchor=title+" "+r["pitch"]
 if blocked.search(norm(anchor)):continue
 body=[norm(x) for f in r["fields"].values() for x in f["paragraphs"]]
 rank=[]
 for o in r["reward_details"]:
  for k,w in enumerate(o["paragraphs"],1):
   if len(w)<=10:continue
   n=norm(w)
   hits=p.findall(n)
   if not hits:continue
   score=len(set(hits))*3+3*len(set(hits)&set(p.findall(norm(anchor))))+int(len(w)<125)
   if score:rank.append((score,o["position"],k,w))
 if not rank:continue
 score,i,j,w=max(rank)
 main=max((r["pitch"], *[v for f in r["fields"].values() for v in f["paragraphs"][:3]]),key=lambda v: min(len(v),70)*0.02 + len(set(p.findall(norm(v)))))
 rows.append((score,r["native_id"],i,j,title,main,w))
for v in sorted(rows,reverse=True):
 print(*(str(s).replace("\t"," ").replace("\n"," ")[:cap] for s,cap in zip(v,(4,9,4,4,53,95,105))),sep="\t")
