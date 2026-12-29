"""Analyze direct full creator bodies from exact unresolved native Ulule launches."""
import argparse
import base64
from collections import Counter,defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from unicodedata import normalize, combining
from urllib.parse import urlsplit
from financed_objects import evidence as exact_objects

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

baseline=repo/"batch105/open-status.json.gz.b64"
open_rows=read_holds(baseline)
assert len(open_rows)==4286
cohort={k for k,v in open_rows.items() if v=="original_reward_scope_unresolved"}
assert len(cohort)==3894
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
for x in (100,103,105):
    known.update(load(repo/f"batch{x}/credited-ids.json"))
known.update(load(repo/"batch103/prior-cohort-credits.json"))
assert len(known)==54062
assert not cohort & known
assert cohort <= population.keys()

REL=word(
    r"deuxieme campagne|seconde campagne|reprise de la campagne|campagne precedente|"
    r"nouvelle tentative|relance de la campagne|premiere campagne (?:ulule|kickstarter)|"
    r"late pledge|reboot|r[eé]edition|reimpression|nouveau tirage|republishing|prolongations?|"
    r"kickstarter|backerkit|gamefound|boomstarter"
)
PLAY=word(
    r"jeu[x]?|game|ludique|figurines?|livre.?jeu|jeu de role|rpg|jdr|ttrpg|dnd|"
    r"map|hexcrawl|hexagones?|cartograph\w*|carte[s]? (?:du monde|de regions?)|"
    r"kit du meneur|minis|dice|escarmouche|aventure[s]? jouable[s]?|cartes de jeu"
)
FUND=word(
    r"financement|collecte|fonds|argent|budget|contribution|cagnotte|cout|precommandes?|"
    r"financer|utilise|produire|creation|production|publication|reparation|impression|"
    r"preparer|enregistrer|tourner|acheter|acquisition|renovation|travaux|organiser|"
    r"edition|soutenir|realiser|vous aider|nous aider|investissement|subvention"
)
OBJECTS={
 "recorded_film":(
    r"tournage (?:du|de notre|d.un|de ce) (?:film|documentaire|court.metrage)|(?:notre|mon) (?:premier )?(?:court.metrage|long.metrage|film documentaire)|"
    r"realiser (?:un|ce|le|notre) (?:film|documentaire|court.metrage)|film (?:documentaire|de fin d.etudes)|we are making a (?:film|documentary|short film)",
    r"acteurs?|actrices?|montage|captation|projection|post.production|materiel de tournage|film[eé]|generique|production|realisation|cadreur",
 ),
 "recorded_music":(
    r"enregistrement (?:de |du |d.)\w+ (?:album|ep|cd)|(?:mon|notre) (?:premier|nouveau|nouvel|deuxieme) (?:album|ep)|"
    r"produire (?:un|le|notre) (?:disque|album|cd|ep)|premier album (?:de|du)|pressage (?:du|d.un|des) (?:vinyles?|disque|cd)",
    r"enregistrement|studio|vinyles?|compact disc|mixage|mastering|musiciens?|album|titre[s]? inedit[s]?|chansons?",
 ),
 "printed_literature":(
    r"(?:mon|notre) premiere? (?:roman|livre|bande dessinee)|(?:mon|notre) roman|"
    r"impression (?:de notre|du|de ce|d.un|de mon) (?:roman|livre|recueil|album jeunesse)|"
    r"(?:bande dessinee|roman) (?:en autoedition|jeunesse|fantastique|de fantasy|graphique)|recueil (?:de poemes|de nouvelles)",
    r"impression|exemplaires?|editeur|editions?|librairie|livres?|bande dessinee|planches|roman|isbn|epub|illustrations?",
 ),
 "live_event":(
    r"festival (?:theatral|de danse|du film|de musique|de cinema|de cirque)|"
    r"representation theatrale|concert (?:de notre|du groupe|de musique|de soutien)|"
    r"(?:notre|un) spectacle (?:de danse|de theatre|musical|de cirque)|"
    r"organiser (?:un|le|notre) (?:concert|festival|spectacle)",
    r"salle|spectateurs?|troupe|location|billets?|scene|tournee|programmation|representations?|cachets?|acteurs?",
 ),
 "shop_or_workshop":(
    r"(?:ouverture|reouverture|creation|amenagement|renovation) (?:du|de mon|de notre|d.un|d.une|de la) (?:cafe|atelier|librairie|boulangerie|epicerie|restaurant|salle de danse|boutique|coffee.shop)|"
    r"ouvrir (?:ma|mon|un|une|notre) (?:boutique|librairie|restaurant|coffee.shop|cafe|atelier|boulangerie|epicerie)",
    r"travaux|boutique|local commercial|depot de garantie|inauguration|normes|loyer|matiere premiere|quartier|clients?|materiel",
 ),
 "medical_or_veterinary_expenses":(
    r"(?:financer|payer|prendre en charge|couverture) (?:les|des|mes|nos|une partie des) (?:frais (?:medicaux|veterinaires|d.hospitalisation|de traitement)|soins (?:veterinaires|medicaux)|consultations)|"
    r"(?:operation|chirurgie) (?:du chien|de notre chat|veterinaire)|soins veterinaires (?:pour|de)",
    r"consultat\w*|veterinaire|operation|soins|hopital|clinique|medicaux|transport|traitement|hospitalis\w*",
 ),
 "social_assistance":(
    r"(?:achat|distribution|acquisition|livraison|financer|fournir) (?:de |des |d.un |les |le )?(?:paniers alimentaires|repas chauds|denrees alimentaires|fournitures scolaires|materiel medical|materiel scolaire|fauteuils roulants)|"
    r"(?:construction|reconstruction|renovation) (?:de notre |de l.|d.une )?(?:ecole|maternite|orphelinat)|"
    r"financer (?:une|des|la) (?:cantine scolaire|cantines scolaires|forages? d.eau|puits|ecole maternelle)",
    r"benevoles?|association|habitants?|ecole|enfants?|familles?|beneficiaires?|plantations?|mat[eé]riel|devis|terres?",
 ),
 "real_world_sports":(
    r"championnats? (?:de france|du monde|d.europe)|participer aux championnats?|"
    r"participation (?:au |aux |a la )?(?:championnat|competition sportive|tournoi sportif|marathon)|"
    r"competition (?:de danse|de natation|sportive)|participer a (?:un|notre) marathon",
    r"entrainements?|club|trajet|hebergement|inscription|transport|deplacement|competition|licence|dossard|athl[eé]tes?",
 ),
}
SIGNS={k:tuple(word(x) for x in patterns) for k,patterns in OBJECTS.items()}

manual={}
p=root/"creator-manual.tsv"
if p.is_file():
    for line in p.read_text().splitlines():
        ident,a,b,kind,rationale=line.split("\t")
        assert int(ident) not in manual
        manual[int(ident)]=(int(a),int(b),kind,rationale)
decisions=[]
receipts=[]
candidate_rows=[]
for ident in sorted(cohort):
    r=captures[ident]
    archived=population[ident]
    loc=[("title_pitch",0,r["title"]+" "+r["pitch"])]
    for key in ("description","description_funding"):
        field=r["fields"][key]
        loc += [(key,i,t) for i,t in enumerate(field["paragraphs"],1)]
    body=[n(t) for _,_,t in loc]
    qualifying=bool(r.get("finished") and r.get("http_status")==200 and r.get("launch_utc") and
        r["launch_utc"][:10]==archived["launch_utc"][:10] and route(r["canonical_url"])==route(archived["canonical_url"]) and
        title(r["title"])==title(archived["title"]))
    other=(titles[title(archived["title"])]|pitches[title(archived["pitch"])]|routes[normalized_route(archived["canonical_url"])])-{ident}
    reason="unresolved_original_creator_scope"
    if not qualifying:
        reason="original_identity_or_outcome_conflict"
    elif other:
        reason="possible_alias_with_"+"_".join(map(str,sorted(other)))
    elif REL.search(" ".join(body)):
        reason="possible_cross_platform_or_relaunch"
    else:
        tentative=[]
        a=b=None
        if ident==71480:
            reason="esports organizer: funded format requires a more specific original anchor"
            open_rows[ident]=reason
            receipts.append(dict(native_id=ident,source_url=r["source_url"],source_sha256=r["body_sha256"],sufficient_identity=True,status=reason))
            continue
        if ident in manual:
            a,b,kind,explanation=manual[ident]
            assert a!=b and 0<=a<len(loc) and 0<=b<len(loc)
            assert body[a] and body[b]
        else:
            outcome=exact_objects(body,n)
            if outcome:
                a,b,kind=outcome
                explanation="Два точных заявления автора подтверждают финансируемый объект и его конкретное назначение, формат или расходы. Указаны оригинальные абзацы."
        if a is not None and b is not None:
            def witness(index):
                f,p,s=loc[index]
                anchor=FUND.search(body[index])
                if index==a:
                    from financed_objects import PATTERNS
                    if kind in PATTERNS:
                        found=PATTERNS[kind][0].search(body[index])
                        if found:anchor=found
                return dict(field=f,paragraph_1based=p or None,excerpt=quote(s,anchor.group() if anchor else ""))
            decisions.append(dict(platform="Ulule",native_id=ident,canonical_url=r["canonical_url"],title=r["title"],
                launch_utc=r["launch_utc"],platform_outcome="cancelled" if r["is_cancelled"] else "funded" if r["goal_raised"] else "below_goal",
                verdict="excluded",rule=kind,scope_evidence=explanation,author_statement=witness(a),author_budget=witness(b),
                source_sha256=r["body_sha256"],source_url=r["source_url"]))
            del open_rows[ident]
            reason="reviewed"
        elif not PLAY.search(" ".join(body)) and len(" ".join(body))>200:
            indices=[i for i,t in enumerate(body) if i>0 and FUND.search(t) and len(t)>27 and len(t)<2250]
            key=indices[0] if indices else 1
            if len(loc)>1:
                candidate_rows.append((ident,key,r["title"],r["pitch"],quote(loc[key][2])))
    if ident in open_rows:
        open_rows[ident]=reason
    receipts.append(dict(native_id=ident,source_url=r["source_url"],source_sha256=r["body_sha256"],sufficient_identity=qualifying,status=reason))
if args.preview:
    for item in candidate_rows:
        print(*(str(x).replace("\t"," ").replace("\n"," ") for x in item),sep="\t")
    print("DECISIONS",len(decisions),dict(Counter(r["rule"] for r in decisions)))
    for row in decisions:
        print("D",row["native_id"],row["rule"],row["title"],row["author_statement"]["excerpt"],row["author_budget"]["excerpt"],sep="\t")
    raise SystemExit
assert len({r["native_id"] for r in decisions})==len(decisions)==4286-len(open_rows)
assert not known & {r["native_id"] for r in decisions}
assert len({route(r["canonical_url"]) for r in decisions})==len(decisions)
for f in root.glob("decisions-*.ndjson"):
    f.unlink()
for offset in range(0,len(decisions),48):
    (root/f"decisions-{offset:04d}.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in decisions[offset:offset+48]))
def packed(name,raw):
    (root/name).write_bytes(base64.b64encode(gzip.compress(raw,mtime=0))+b"\n")
packed("open-status.json.gz.b64",json.dumps(sorted(open_rows.items()),ensure_ascii=False).encode())
packed("original-receipts.ndjson.gz.b64","".join(json.dumps(r,ensure_ascii=False)+"\n" for r in receipts).encode())
put("credited-ids.json",sorted(r["native_id"] for r in decisions))
put("merge-audit.json",dict(eligible_frontier=4286,original_creator_bodies_examined=3894,reviewed=len(decisions),unresolved=len(open_rows),
    by_verdict=dict(Counter(r["verdict"] for r in decisions)),by_rule=dict(Counter(r["rule"] for r in decisions)),
    prior_exact_credited_ulule=len(known),overlap_with_prior_credit=0,
    input_sha256={str(x.relative_to(repo)):sha256(x.read_bytes()).hexdigest() for x in (*refs,baseline)},
    examined_dispositions=dict(Counter(r["status"] for r in receipts))))
print(len(decisions),len(open_rows))
