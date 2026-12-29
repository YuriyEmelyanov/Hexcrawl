"""Conservative first-party scope screening of Ulule archival holds."""
import argparse, csv, gzip, hashlib, json, re
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit
from unicodedata import normalize, combining
from format_rules import STRONG, TARGET, DECLARED, DIRECT_BUDGET
from funding_object import evidence as funded_object
from offer_pairs import evidence as offer_pairs
from reward_scope import evidence as reward_scope
from multilingual_purpose import evidence as multilingual_purpose
from direct_purpose import evidence as direct_purpose
from title_pitch_scope import evidence as title_pitch_scope
from mixed_scope import evidence as mixed_scope
from creator_object import evidence as creator_object
from funded_deliverable import evidence as funded_deliverable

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
RULES={
    "produced_film": r"court[ -]?metrages?|long[ -]?metrages?|films? (?:documentaires?|d.animation|de fiction)|documentaire audiovisuel",
    "recorded_music": r"(?:album musical|album de (?:musique|chansons)|(?:premier|second|deuxieme|nouveau|[0-9]+e) album (?:de [a-z]+ )?(?:de jazz|de rock|de rap|enregistre|musical)|(?:enregistrement|mixage|mastering|pressage) (?:de |des |du |d.un |de notre |de mon |de l.){1,2}(?:album|ep\b|cd\b|vinyles?|disques?)|(?:album|disque|ep) (?:en (?:cd|vinyle)|(?:sur |au )?format vinyle))",
    "produced_comic": r"(?:albums? de bande dessinee|tome (?:[0-9]+|deux|trois) de (?:notre |ma |la )?bande dessinee|bande dessinee (?:documentaire|autobiographique|historique|humoristique)|(?:imprimer|impression|tirage|edition) (?:de |de la |de notre |de ma |d.une ){1,2}bande dessinee)",
    "printed_poetry_or_recipes": r"recueils? (?:de poemes|de poesie)|livres? de (?:recettes(?: de cuisine)?|cuisine)",
    "acquired_gear":r"appareil photo\b|cameras? (?:de tournage|video)|tracteurs? agricoles?|machines? a coudre|four (?:a bois|professionnel|a pain)|defibrillateurs?",
    "built_premises":r"(?:construction|renovation|amenagement|ouverture) (?:d.une |d.un |de la |du |des |de notre |de mon |d.un nouveau |d.une nouvelle ){1,2}(?:bibliotheques?|microcreches?|boulangeries?|patisseries?|restaurants?|fromageries?|ecoles?|salles? de classe|ateliers? de ceramique|refuges? pour (?:animaux|chiens?)|orphelinats?|studios? d.enregistrement|salles? de spectacles?)",
    "actual_sport": r"(?:participation |participer |inscription )?(?:a |au |aux )?(?:4l trophy|(?:championnats?|coupes?) (?:du monde|de france) de (?:rugby|football|natation|escrime|cyclisme|biathlon|aviron)|marathon (?:de paris|de new york|de londres|de berlin))",
    "arts_display":r"exposition (?:photographique|de photographies|de peinture|de sculptures)",
    "physical_festival":r"festival d.avignon|festival (?:de musique|de theatre|de danse|de cirque)",
}
RULES={k:re.compile(r"\b(?:"+v+r")\b") for k,v in RULES.items()}
PURCHASE=re.compile(r"\b(?:financ\w*|budget\w*|achat|acheter|acquisition|payer|couvr\w*|payer|location|louer|frais|cout\w*|depens\w*|contribu\w*|collecte|argent|fonds|tirage|fabricat\w*|produi\w*|production|impress\w*|imprimer|edition|pressage|pourra .{0,30}permettre)\b")

BOOK_TITLE = re.compile(r"\b(?:livre|livret|album|roman|recueil|ouvrage|editions?|ebook|tome|manga|guide|bd|essai|comic|book|novela|libro|libretto|fumetto|boek)\b")
BOOK_BUDGET = re.compile(r"\b(?:imprimer|impression|imprimeur|reliure|tirage|maquettage|premier tirage|imprenta|impresion|encuadernacion|printing|binding|drukken|stampa|tipografia)\b")

def match(regex, paragraphs, require_payment=False):
    for i, raw in enumerate(paragraphs):
        s=norm(raw)
        if require_payment and not PURCHASE.search(s):
            continue
        if m:=regex.search(s):
            return i, m.group()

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
        heading_evidence = None
        mode = "paired_explicit_creator_statements"
        if i in manual:
            mode = "manual"
            j,k,rule,exp=manual[i]
            assert 0 <= j < len(b) and -1 <= k < len(f)
            w1,w2=exp,exp
        elif MIXED.search(text) or TARGET.search(text):
            mixed = mixed_scope(b, f, norm)
            if len(mixed) != 1:
                hold("tabletop_game_or_mixed")
                continue
            scope, heading, (j, w1) = mixed[0]
            rule = "verified_mixed_" + scope
            exp = heading + " / " + w1
            heading_evidence = cut(b[0], heading)
            mode = "explicit_game_related_format"
            k, w2 = -1, ""
        else:
            matched=[]
            for rule,rx in RULES.items():
                m1,m2=match(rx,b),match(rx,f,True)
                if m1 and m2:
                    matched.append((rule,m1,m2))
            if not matched:
                for rule,(obj,cost) in STRONG.items():
                    m1,m2=match(obj,b),match(cost,f)
                    if m1 and m2:
                        matched.append((rule,m1,m2))
            if not matched:
                matched = funded_object(b, f, norm)
            if not matched:
                matched = offer_pairs(b, f, norm)
            if not matched:
                matched = funded_deliverable(b, f, norm)
            if not matched:
                matched = multilingual_purpose(b, f, norm)
            if not matched:
                for rule, obj in DECLARED.items():
                    m1,m2=match(obj,b[:16]),match(DIRECT_BUDGET,f[:9])
                    if rule == "creator_fixed_book" and not BOOK_TITLE.search(norm(b[0])):
                        m2 = match(BOOK_BUDGET, f[:9])
                    if m1 and m2 and len(f[m2[0]].split())>=9:
                        matched.append((rule,m1,m2))
            if len(matched) == 1:
                rule,(j,w1),(k,w2)=matched[0]
                exp=w1 if rule.startswith("creator_") else w2
            elif not matched and len(reward_matches := reward_scope(b, c["reward_titles"], norm)) == 1:
                scope, headline, (j, w1), (rk, reward_term) = reward_matches[0]
                mode = "creator_headline_description_and_reward"
                rule = "reward_verified_" + scope
                exp = headline + " / " + reward_term
                k, w2 = -1, ""
                reward_evidence = {"position_1based": rk, "label": c["reward_titles"][rk - 1]}
            elif not matched and len(creator_matches := creator_object(b, norm)) == 1:
                scope, headline, (j, w1) = creator_matches[0]
                mode = "creator_headline_and_independent_story"
                rule = "typed_original_" + scope
                exp = headline + " / " + w1
                heading_evidence = cut(b[0], headline)
                k, w2 = -1, ""
            elif not matched and len(pitches := title_pitch_scope(c["title"], c["pitch"], norm)) == 1:
                scope, title_term, pitch_term = pitches[0]
                mode = "specific_title_and_creator_pitch"
                rule = "original_pitch_" + scope
                exp = title_term + " / " + pitch_term
                j, k, w1, w2 = 0, -1, pitch_term, ""
            elif not matched and (purposes := direct_purpose(b, f, norm)):
                scope, field, location, expenditure = purposes[0]
                mode = "self_contained_explicit_funded_use"
                rule = "original_named_purpose_" + scope
                exp = expenditure
                j, w1 = (location + 1, expenditure) if field == "story" else (0, "")
                k, w2 = (location, expenditure) if field == "budget" else (-1, "")
            else:
                hold("explicit_funded_output_needs_review")
                continue
        out.append({"platform":"Ulule","native_id":i,"title":c["title"],"canonical_url":c["canonical_url"],
        "launch_utc":c["launch_utc"],"source_url":c["source_url"],"source_sha256":c["body_sha256"],"verdict":"excluded",
        "rule":rule,"scope_evidence":exp,"decision_kind":mode,"reward_evidence":reward_evidence,"heading_evidence":heading_evidence,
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
