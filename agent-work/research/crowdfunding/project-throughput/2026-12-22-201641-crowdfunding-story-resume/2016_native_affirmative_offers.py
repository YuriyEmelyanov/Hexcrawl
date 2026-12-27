"""Find new reproducible offer classes in dated native Kickstarter metadata."""
import argparse
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import re
import sqlite3

SAFEGUARD = re.compile(
    r"\b(?:ttrpg|rpg|rôle|d[ ]*&[ ]*d|dnd|hex\w*|table[ -]?top|role[ -]?play\w*|"
    r"spielroll\w*|rollenspiel|board games?|boardgame|jeu (?:de plateau|de société)|miniatures?|"
    r"map(?:s|ping|maker|making)?|cartograph\w*|wilderness|dungeon\w*|gamemaster|"
    r"run a campaign|world[ -]?build\w*|campaign setting|"
    r"expansion pack|module|supplement|addon|add-on|companion game|stretch goals?|"
    r"interactive (?:story|novel|book)|choose your own|print.and.play|gamebook|"
    r"we also (?:offer|include|make|deliver)|comes with (?:a game|a deck)|"
    r"jeu de r[ôo]les?|juego de rol|gioco di ruolo|遊戲|桌游|桌遊)\b", re.I
)
# Category is corroboration only. Each clause specifies a deliverable in context.
RULES = [
    ("live_stage_production", ("theater/", "theater", "dance/", "art/performance art"),
     r"\b(?:stag(?:e|ing) (?:a production of|our|my|a new) |premier(?:e|ing) (?:our|my|a new) |"
     r"produc(?:e|ing|tion of) (?:a new |our |my |the )?(?:play|musical|stage show)|"
     r"(?:bringing|taking) (?:our|my|the|this) .{2,35} (?:play|show|production) to|"
     r"(?:premiere|perform|stage|bring) .{1,37} (?:at the |to the |at |to )(?:\w+ Fringe|Edinburgh|FringeNYC))\b",
     r"\b(?:actors?|cast|director|costumes|sets|stages?|reading|premiere|rehears\w*|tickets?|festival|theater|theatre|"
     r"Fringe|opening night|audience|performance|venue|shows?)\b",
     "A named live production or staged performance with a venue, performance occasion, or production detail."),
    ("printed_static_visual_object", ("art/", "photography/", "design/", "publishing/", "crafts/"),
     r"\b(?:screen[- ]printed (?:poster|art print|artwork)|letterpress (?:print|poster)|(?:gallery|fine art) (?:print|poster)|"
     r"print edition of (?:my|our|the|a)|publishing (?:a|our|my|the) (?:book of photographs|photography book|photo book))\w*\b",
     r"\b(?:signed|ink|paper|framed|photos|photographs|photography|limited edition|edition of \d+|paperback|hardback|hardcover|"
     r"portrait|visual art|print run|metallic|illustrated|hand[ -]pulled|printmaking|screen print|giclée|giclee)\b",
     "A specific static art print or photography edition with a material, printed form, or production detail."),
    ("food_preparation_business", ("food/", "food"),
     r"\b(?:(?:start|launch|open|build|bringing|fund|our first) (?:up )?(?:my |our |a |an |the )?(?:food truck|bakery|restaurant|"
     r"café|cafe|pizzeria|coffee shop|chocolate shop|deli|ice cream shop)|(?:our|my) (?:first |new )?(?:coffee roastery|artisan bakery))\b",
     r"\b(?:bake\w*|bread|coffee beans?|coffee roasting|coffee drinks|pastries|meals?|kitchen|commercial oven|dining|pizza|"
     r"cuisine|cook\w*|opening|serve|sandwich\w*|gourmet|dough|coffee equipment|tasting)\b",
     "A positively identified food service, facility, or business opening with its food or kitchen operation specified."),
    ("french_form_and_intent", ("art/", "photography/", "comics/", "publishing/", "film & video/", "theater/", "music/"),
     r"\b(?:publier (?:mon|notre|un|ce) (?:roman|livre|recueil|album)|imprimer (?:mon|notre|un|ce) (?:roman|recueil|livre|album)|"
     r"(?:réaliser|financer|tourner|produire) (?:un|mon|notre|ce) (?:court[- ]métrage|long[- ]métrage|documentaire|film)|"
     r"(?:enregistrer|produire|sortir|presser) (?:un|mon|notre|ce) (?:album|disque|premier album|premier disque)|"
     r"(?:monter|créer|présenter) (?:un|notre|ce|cette|une) (?:spectacle|pièce de théâtre|comédie musicale))\b",
     r"\b(?:édition|imprim\w*|tournage|acteu\w*|musiciens?|pochettes?|enregistrement|chansons?|scène|vinyle|librairie|"
     r"écrit\w*|chapitres?|pages?|romans?|photographies?|narration|histoire|personnages?|concert|théâtre)\b",
     "The French-language author names the planned performance, recording, film or publication and supplies a contextual format detail."),
    ("maker_hardware_use", ("crafts/", "technology/", "design/"),
     r"\b(?:designed (?:to|for) (?:slicing|cleaning|refilling|dispensing|charging|protecting|holding|securing)|"
     r"(?:holder|stand|mount|bracket|case|adapter|attachment) (?:for|to) (?:the |your |a |an )?"
     r"(?:smart ?phone|phone|iPhone|iPad|tablet|camera|GoPro|laptop|computer|bicycle|bike|car|television|TV|monitor|microphone|camera lens)|"
     r"(?:rechargeable|portable|cordless) (?:desk light|headlamp|flashlight|battery charger|lamp|work light)|"
     r"(?:coffee grinder|food thermometer|bicycle bell|bike rack|bicycle pump|desk lamp|wall hooks?|barbecue stand)\b)",
     r"\b(?:machined|alumini?um|plastic|steel|brass|3d[- ]printed|patented|prototype|mount\w*|designed|protecti\w*|"
     r"support\w*|battery|stainless|screw\w*|fold\w*|hold(?:s|er|ing)?|compact|portab\w*|leather|ergonomic|"
     r"attach\w*|wireless|compatible|grip|charge\w*|adjustabl\w*|wooden|silicone)\b",
     "The creator specifies a consumer hardware product and its physical user action or fabrication property."),
    ("music_recording_budget", ("music/", "music", "dance/", "theater/"),
     r"\b(?:(?:help|support|back|fund) (?:me |us |our |my )?(?:record|mix|master|release|press|finish)\w*|"
     r"record(?:ing|ed)? (?:our|my|their|his|her|a) (?:first|second|debut|new|next|latest)? ?(?:album|record|EP|single)|"
     r"finish (?:our|my|their) (?:EP|album|record)|(?:studio time|studio costs|recording costs) for|"
     r"vinyl (?:pressing|reissue|album|edition))\b",
     r"\b(?:album|EP|vinyl|record|recording|studio|song\w*|mixing|mastering|guitar|record label|track\w*|CDs?|vocals?|"
     r"acoustic|music video|choir|orchestra|piano|indie|rock|jazz|music)\b",
     "A specific music recording, production or release commitment with supporting recording format or production detail."),
]
RULES = [(i,scope,re.compile(primary,re.I),re.compile(detail,re.I),basis) for i,scope,primary,detail,basis in RULES]
ALT = re.compile(r'"{2,}|&(?:quot|#34);')
CLEAR_FINANCE = re.compile(r"\b(?:will|goal|project|wanted|raise|produce|help|create|design\w*|launch|record|sell|brought|bringing|"
                           r"start|manufactur\w*|portab\w*|new|first|patent\w*|introduc\w*|prototype|offer\w*|making|"
                           r"open|build|présente|aide[rz]|soutenir|nouveau|nouvelle|prototype)\b",re.I)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("known", type=Path)
    parser.add_argument("open",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--archive-cache", type=Path, action="append", required=True)
    args = parser.parse_args()
    prior_ids = set(json.loads(args.known.read_text()))
    pending = set(json.loads(args.open.read_text())) - prior_ids
    corpus = defaultdict(list)
    for cache in args.archive_cache:
        with sqlite3.connect(cache) as db:
            for row in db.execute("select * from archives"):
                nid,title,dt,category,outcome,route,pitch,source,line,member,identity,group = row
                if nid in pending and dt and title and pitch and route and source and line and "2010-01-01" <= dt < "2026-12-04":
                    corpus[nid].append(row)
    decisions = []
    counts = Counter()
    ambiguous = []
    for nid, rows in corpus.items():
        dates = {r[2] for r in rows}
        routes = {r[5].split("?",1)[0].rstrip("/") for r in rows}
        if len(dates)!=1 or len(routes)!=1:
            ambiguous.append([nid,"unresolved_native_timestamp_or_project_route"])
            continue
        if any(SAFEGUARD.search(r[1] + " " + r[6]) for r in rows):
            counts["mixed_offer_or_scope_hold"] += 1
            continue
        for row in sorted(rows,key=lambda r: len(ALT.sub('"',r[6])),reverse=True):
            nid,title,dt,category,outcome,route,pitch,source,line,member,identity,group = row
            cleaned = " ".join(ALT.sub('"',pitch).split())
            if len(cleaned)<38:
                continue
            for key,scope,product,detail,basis in RULES:
                if not category.startswith(scope):
                    continue
                prod = product.search(title+" "+cleaned)
                mark = next((m for m in detail.finditer(cleaned) if not prod or m.group().casefold() not in prod.group().casefold()),None)
                if not prod or not mark or not CLEAR_FINANCE.search(cleaned):
                    continue
                record = {"platform":"Kickstarter","native_id":nid,"title":title,"launch_utc":dt,"launch_year":int(dt[:4]),
                          "canonical_url":next(iter(routes)),"source_url":source,"source_locator":{"file_or_archive_member":member,
                          "physical_line":line,"source_group":group,"identity_source":identity},"source_category":category,
                          "outcome_as_reported":outcome,"status":"excluded","rule":key,"basis":basis,
                          "evidence_terms":[prod.group(),mark.group()],"audit_pitch":cleaned}
                decisions.append(record)
                counts[key] += 1
                break
            else:
                continue
            break
    decisions.sort(key=lambda r:(r["launch_year"],r["native_id"]))
    args.output.write_text(json.dumps({"rows":decisions,"counts":counts,"conflicts":ambiguous,"native_queue":len(pending),"with_source_text":len(corpus)},ensure_ascii=False))
    print(len(pending),len(corpus),len(decisions),counts,len(ambiguous))


if __name__ == "__main__":
    main()
