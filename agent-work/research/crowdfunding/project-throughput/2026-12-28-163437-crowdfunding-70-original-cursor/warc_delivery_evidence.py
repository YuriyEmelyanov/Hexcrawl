"""Find unresolved campaigns with an explicit promised product and matching reward detail."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import random
import re
import sys
from review_warc import PROTECT, GENERIC_MAP

SCOPE=re.compile(
    r"\b(?:board games?|miniature games?|table top|print.and.play|pnp edition|"
    r"interactive (?:novel|book)|adventure book|playable (?:map|module|campaign)|"
    r"campaign guide|fantasy atlas|build (?:a|your own) world|choose your own|"
    r"city builders?|mapmakers?|battle ?maps?|world map|games? included|"
    r"rollenspiel|juego de rol|jeu de r[oô]le|cartography|dice gaming|adventures for your players)\b",re.I)

def terms(x):
    return re.compile(r"\b(?:"+x+r")\b",re.I)

FAMILIES=(
    ("physical manufacture and promised matching item",
     r"3d printers?|laser engrav(?:er|ers|ing)|cnc mills?|cnc router|"
     r"automatic (?:soap|food) dispenser|portable air pump|bicycle pump|"
     r"electric coffee grinder|coffee dripper|cocktail (?:stirrers?|measuring|key)|"
     r"bread cutter|jar opener|magnetic wall hooks?|keychain holders?|"
     r"toy model kits?|self.propell(?:ed|ing) mechanical models|"
     r"mechanical wooden models?|cycling helmets?|charging docks?|"
     r"phone (?:cases?|holders?|stands?)|portable battery packs?|cardboard sculptures?|"
     r"stainless steel (?:mugs?|cups?|utensils?)|"
     r"reflective strips?|leather handbags?|phone tripod|drinkware|"
     r"hands.free (?:lamp|light)|modular cable organizers?|"
     r"air purifier|rechargeable bike light|wristwatch(?:es)?|"
     r"watch(?:es)? with (?:a|an) (?:automatic|quartz) movement|"
     r"3d scanner|sewing patterns?|scented candles?|cozy fragrance",
     r"rechargeable|stainless steel|brass|plastic|magnet\w*|adjustable|"
     r"prototype|manufactur\w*|machine|"
     r"screen|alumin\w*|hand.made|wooden|silicone|carry|designed to|"
     r"compact design|mechanism|capacity|fabric|secure\w*|equipped with",
     r"includes?:?|receive|advance order|units?|pre.order|comes with|choose|delivered"),
    ("conventional fixed reading edition as a publishing reward",
     r"coloring books?|colouring books?|illustrated encyclopedia|"
     r"(?:hardcover|paperback) (?:book|novel|anthology)|"
     r"(?:poetry|literary) (?:anthology|collection|journal)|"
     r"young adult (?:trilogy|fiction|novel)|ya (?:trilogy|fantasy|novel)|"
     r"graphic novel|cookbooks?|cookery book|translation of (?:my|our|the) book|"
     r"fossil coloring book|essay anthology|academic (?:book|monograph)|"
     r"book of (?:recipes|photos|poems|illustrations)|hardback edition|"
     r"collection of (?:essays|stories|poems|interviews)|"
     r"edici[oó]n ilustrada|revista (?:del|de) (?:ciclismo|ciclocross|arte)|"
     r"libro (?:impreso|ilustrado)|livre (?:de contes|pour enfants)|"
     r"magazine litt[eé]raire|anthologie de",
     r"publish\w*|illustr\w+|print\w*|"
     r"typesetting|binding|covers?|\d+ pages|"
     r"readers?|volume|author\w*|editor|bookstore|"
     r"imprim\w*|impression|exemplar\w*|critique|r[eé]dacti\w+",
     r"signed (?:book|copy|copies)|paperback|hardcover|hardback|"
     r"book in (?:pdf|epub)|(?:printed|physical) cop\w*|"
     r"printed edition|digital (?:copy|edition|book)|"
     r"(?:un|dos|tres) ejemplares?|libro impreso|"
     r"livre d[eé]dicac[eé]|exemplaire imprim[eé]|couverture rigide"),
    ("recorded series with a named distribution or viewing reward",
     r"animation series|animated (?:tv|television|comedy|series|short)|"
     r"(?:short|feature|documentary) film|film (?:documentary|series)|"
     r"documentary (?:dvd|series)|video documentary|"
     r"podcast (?:episodes?|series)|comedy (?:short|pilot|series)|"
     r"pilot episode|serial comedy|student film|"
     r"screen (?:comedy|documentary)|"
     r"court.m[eé]trage|s[eé]rie documentaire|pel[ií]cula documental",
     r"episode|direct\w*|footage|cast|screen\w*|post.production|"
     r"screenwriter|production costs|animated|"
     r"film\w*|film festival|tournage|realiza\w*",
     r"film credits?|producer credit|(?:film|movie) premiere|"
     r"early (?:viewing|screening)|dvd(?: copy)?|"
     r"film (?:screening|download)|digital download of (?:our|the) film|"
     r"viewing link|behind.the.scenes|screening tickets|"
     r"projection|visionnage"),
    ("consumer software with a specified non-map workflow and release",
     r"recipe (?:app|database)|workout (?:tracker|app|calendar)|"
     r"(?:food|grocery|pizza) delivery (?:app|platform)|"
     r"e.commerce marketplace|calendar (?:software|app)|expense tracker|"
     r"(?:bookkeeping|accounting) (?:app|software)|"
     r"new kind of social network|open.source social network|"
     r"(?:photo|video) editing (?:app|software)|"
     r"(?:online|live) video call|website hosting platform|"
     r"voting kiosk|convenient book search|event.ticketing platform|"
     r"language learning (?:site|app)|solar monitoring app",
     r"build\w*|software|online|users?|specialized|"
     r"account|customer|provider|service|pricing|"
     r"install|web server|download|released?|tested",
     r"early access|app (?:download|license)|(?:beta|alpha) version|"
     r"launch access|software (?:license|download)|"
     r"online (?:call|session)|subscription|lifetime account|"
     r"platform access|app store|download"),
)
RULES=[(n,terms(a),terms(b),terms(c)) for n,a,b,c in FAMILIES]

def verdict(row):
    if row.get("reason") or len(row.get("story",""))<200 or not row.get("rewards"):
        return None
    intro=" ".join((row["title"],row["blurb"],row["story"][:900]))
    fuller=" ".join((intro,row["story"],*row["rewards"]))
    if PROTECT.search(fuller) or GENERIC_MAP.search(fuller) or SCOPE.search(fuller):
        return None
    rewards=row["rewards"]
    for rule, offer, production, delivery in RULES:
        item=offer.search(intro)
        detail=production.search(row["story"])
        if not (item and detail):
            continue
        provision=next(((r,delivery.search(r)) for r in rewards
                        if delivery.search(r) and (not rule.startswith("physical") or offer.search(r))),None)
        if provision:
            reward, declared=provision
            result={k:v for k,v in row.items() if k not in ("story","blurb","rewards")}
            return dict(result,status="excluded_explicit_non_target_offer",rule=rule,
                        offered_object=item.group(),production_detail=detail.group(),
                        reward_detail=reward[max(0,declared.start()-25):declared.end()+55])
    return None

def main():
    source,out=map(Path,sys.argv[1:3])
    exclude={j["native_id"] for p in map(Path,sys.argv[3:]) for j in map(json.loads,p.open())}
    counts=Counter()
    groups=defaultdict(list)
    with (out/"kickstarter-original-delivery-decisions.ndjson").open("w") as stream:
        for row in map(json.loads,source.open()):
            if row["native_id"] in exclude or row.get("reason"):
                continue
            counts["open_verified_sources"]+=1
            if decision:=verdict(row):
                counts[decision["rule"]]+=1
                groups[decision["rule"]].append([row["native_id"],row["title"],
                            decision["offered_object"],decision["production_detail"],decision["reward_detail"]])
                print(json.dumps(decision,ensure_ascii=False),file=stream)
    rng=random.Random(32719)
    (out/"delivery-audit.json").write_text(json.dumps({
        "counts":counts,
        "samples":{rule:rng.sample(rows,min(len(rows),35)) for rule,rows in groups.items()}
    },ensure_ascii=False,indent=2)+"\n")

if __name__=="__main__":
    main()
