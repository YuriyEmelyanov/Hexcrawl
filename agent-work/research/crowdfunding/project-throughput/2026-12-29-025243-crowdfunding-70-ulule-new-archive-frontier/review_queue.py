"""Rank suggestive author paragraphs to make manual review traceable."""
import json,re,sys
from pathlib import Path
from screen import norm, cut
p=Path(__file__).parent
pending={row["native_id"] for row in json.loads((p/"inventory.json").read_text())}
ids={int(x.split("\t",1)[0]) for x in (p/"manual.tsv").open()}
for f in ("catalogue-accepted.ndjson","decisions.ndjson"):
    if (p/f).exists():
        ids.update(json.loads(row)["native_id"] for row in (p / f).read_bytes().split(b"\n")[:-1])
skip_before=int(sys.argv[1]) if len(sys.argv)>1 else 0
allow_after=int(sys.argv[2]) if len(sys.argv)>2 else 999999
words=re.compile(r"\b(?:projet|finance\w*|notre objectif|nous souhaitons|nous voulons|acheter|acheteur|financement|production|edition|ouvrage|tirage|contribution|realiser|realisateur|court.metrage|long.metrage|documentaire|equipement|musique|imprimer|cinema|campagne|salaires|travaux|renovation|restaurer|faciliter|frais|couts?|co[uû]t|scenari\w*|captation|temps|montage|materiel|construction|livre|accessoires|livraison|cont\w*partie|couture|soutenir|conc\w*rt|recueil|exposition|photogr\w*|peinture|fonder|\w*dfunding|soporte|sostegn\w*|proget\w*|libro|libri|obra|fotograf\w*|film|album|vestit\w*|rotul\w*|gravar|camiseta|scol\w*|escuel\w*|conciert\w*|escen\w*|filmare|finanzi\w*|racc\w*|print\w*|product\w*|donat\w*|intend\w*|creat\w*)\b")
def pick(a):
    choices=[]
    for i,v in enumerate(a[:36]):
        if len(v)<40:continue
        vs=norm(v); look=words.search(vs)
        score=5*bool(look)+min(len(set(words.findall(vs))),5)-i/9 - max(0,len(v)-800)/900
        choices.append((score, i, v, look.group() if look else ""))
    if not choices:return (-1,"")
    _,i,v,w=max(choices)
    return i,cut(v,w)
count=0
limit=int(sys.argv[3]) if len(sys.argv)>3 else 10000
for ln in (p/"captures.ndjson").read_bytes().split(b"\n")[:-1]:
    r=json.loads(ln); i=r["native_id"]
    if i not in pending or i in ids or not skip_before<i<=allow_after or r.get("failure"):continue
    a=[r["title"]+" "+r["pitch"]]+r["fields"]["description"]["paragraphs"]; f=r["fields"]["description_funding"]["paragraphs"]
    j,v=pick(a[1:]); j=j+1 if j>=0 else 0
    k,w=pick(f)
    if not v and not w:continue
    print(i,j,k,r["title"][:51],v[:139],w[:108],sep="\t")
    count+=1
    if count>=limit:break
