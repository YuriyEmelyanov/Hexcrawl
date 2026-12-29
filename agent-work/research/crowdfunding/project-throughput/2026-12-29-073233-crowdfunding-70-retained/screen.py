"""Conservative first-party scope screening of Ulule archival holds."""
import argparse, csv, gzip, hashlib, json, re
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit
from unicodedata import normalize, combining
from format_rules import TARGET
from concrete_offer import propose as concrete_offer
from named_offer import evidence as named_offer
from explicit_scope import evidence as explicit_scope
from funded_objects import evidence as funded_objects
from concrete_products import evidence as concrete_products
from bound_deliverable import evidence as bound_deliverable
from offer_labels import evidence as offer_labels
from physical_deliverables import evidence as physical_deliverables
from author_purpose import evidence as author_purpose

def norm(s):
    return " ".join("".join(c for c in normalize("NFKD",str(s or "").lower().replace("’","'")) if not combining(c)).split())

def name(s):
    return re.sub(r"\W+"," ",norm(s)).strip()

def day(s):
    return datetime.fromisoformat(s).date().isoformat()

def route(s):
    return urlsplit(s or "").path.strip("/").lower()

ALIAS=re.compile(r"\b(?:relaunch\w*|relance de la campagne|nouvelle campagne|nouveau lien|reprise de la campagne|precedent\w* campagne|nueva campana|previous kickstarter|on recommence a zero)\b")
MIXED=re.compile(r"\b(?:jeu[x]?|game[s]?|jouable|joueur[s]?|joueuse[s]?|roleplay\w*|rolist\w*|rpg|ttrpg|jdr|dnd|hexcrawl|donjon\w*|dungeon\w*|hexagon\w*|tabletop|gamebook|cartograph\w*|carte[s]? (?:du monde|de regions?|hex\w*)|figurine[s]?|scenario[s]? de jeu|wanderhome|mazes|dice|miniatures|wargame|ludique[s]?|gamifi\w*|jeu de role|role[ -]?playing|juego|jogos?|rollenspiel|gioco|videogame)\b|\bd&d\b")
def cut(text, term):
    if len(text)<=250:return text
    pos=norm(text).find(term)
    if pos<0:return text[:230]
    start=max(0,pos-80)
    return text[start:start+230]

def run(p):
    inventory={r["native_id"]:r for r in json.loads((p/"inventory.json").read_text())}
    seen=set()
    counts=Counter()
    out, holds=[],[]
    manual={}
    inherited = {int(k):v for k,v in json.loads((p/"inherited-holds.json").read_text()).items()}
    if (p/"manual.tsv").exists():
        for i,j,k,rule,exp in csv.reader((p/"manual.tsv").open(),delimiter="\t"):
            assert int(i) not in manual
            manual[int(i)]=(int(j),int(k),rule,exp)
    # The collector appends. Read complete physical lines only.
    snapshot = p / "captures-snapshot.ndjson"
    captures = (snapshot if snapshot.exists() else p / "captures.ndjson").read_bytes()
    for data in captures.split(b"\n")[:-1]:
        c=json.loads(data)
        i=c["native_id"]
        assert i not in seen
        seen.add(i)
        def hold(reason):
            counts[reason]+=1
            holds.append((i,reason))
        if i not in inventory:
            hold("already_credited_or_alias")
            continue
        a=inventory[i]
        if c.get("http_status")!=200 or c.get("failure"):
            hold("original_unavailable")
            continue
        if not c.get("finished") or not c.get("launch_utc") or not c.get("canonical_url") or route(a["canonical_url"])!=route(c["canonical_url"]) or name(a["title"])!=name(c["title"]) or day(a["launch_utc"])!=day(c["launch_utc"]):
            hold("title_route_date_or_finish_conflict")
            continue
        desc=c["fields"]["description"]; finance=c["fields"]["description_funding"]
        b=[c["title"]+" "+c["pitch"]]+desc["paragraphs"]
        f=finance["paragraphs"]
        text=norm(" ".join(b+f+[str(w or "") for w in c["reward_titles"]]))
        if ALIAS.search(text):
            hold("prior_launch_or_relaunch")
            continue
        reward_evidence = None
        manual_reward_examples = None
        heading_evidence = None
        mode = "paired_explicit_creator_statements"
        if i in manual:
            mode = "manual"
            j,k,rule,exp=manual[i]
            assert 0 <= j < len(b) and -1 <= k < len(f)
            if rule=="hold":
                hold(exp)
                continue
            w1,w2=exp,exp
            if k < 0:
                manual_reward_examples = [
                    {"position_1based": position, "label": labels}
                    for position, labels in enumerate(c["reward_titles"][:8], 1)
                    if labels
                ] or None
        elif (inherited[i] in ("explicit_funded_output_needs_review", "tabletop_game_or_mixed")
              and (offer := physical_deliverables(b[0],b[1:],f,c["reward_titles"],norm))):
            family,j,k,w1,w2,ri=offer
            rule="corroborated_"+family
            mode="original_author_offer_and_cost_or_reward"
            exp=w1+" / "+w2
            if ri:
                reward_evidence={"position_1based":ri,"label":c["reward_titles"][ri-1]}
        elif (inherited[i] in ("explicit_funded_output_needs_review", "tabletop_game_or_mixed")
              and (purpose := author_purpose(b[0], b[1:], f, c["reward_titles"], norm))):
            family,j,k,exp=purpose
            w1,w2=exp,exp
            rule="direct_creator_"+family
            mode="direct_original_funding_clause"
        else:
            hold(inherited[i])
            continue
        out.append({"platform":"Ulule","native_id":i,"title":c["title"],"canonical_url":c["canonical_url"],
        "launch_utc":c["launch_utc"],"source_url":c["source_url"], "source_sha256":c["body_sha256"],"verdict":"included" if rule=="ready_regional_hexcrawl" else "excluded",
        "rule":rule,"scope_evidence":exp,"decision_kind":mode,"reward_evidence":reward_evidence,"manual_reward_examples":manual_reward_examples,"heading_evidence":heading_evidence,
        "author_statement":{"field":desc["source_field"] if j else "title_pitch","paragraph_1based":j or None,"excerpt":cut(b[j],w1)},
        "author_budget":{"field":finance["source_field"],"paragraph_1based":k+1,"excerpt":cut(f[k],w2)} if k>=0 else None,
        "queue_position":a["queue_position"],"archive":a.get("archive") or a.get("source_url"),"archive_offset":a.get("offset",a.get("source_offset")),"platform_outcome":c["status"]})
    for fn,data in {"fresh-audit.json":{"attempted":len(seen),"reviewed":len(out),"holds":dict(counts),
                                         "by_rule":dict(Counter(x["rule"] for x in out)),"by_mode":dict(Counter(x["decision_kind"] for x in out))},
                    "fresh-hold-reasons.json":holds,"fresh-attempted.json":sorted(seen),
                    "fresh-unattempted.json":sorted(inventory.keys()-seen)}.items():
        (p/fn).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
    pending = p / "decisions.tmp"
    pending.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out))
    pending.replace(p / "decisions.ndjson")
    print(len(out),counts)

if __name__=="__main__":
    run(Path(__file__).parent)
