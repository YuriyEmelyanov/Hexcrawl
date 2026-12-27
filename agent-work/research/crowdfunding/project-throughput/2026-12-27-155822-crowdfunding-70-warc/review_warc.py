"""Separate verified Kickstarter funded formats from protected and insufficient cases."""
from collections import Counter
from importlib import import_module
import json
from pathlib import Path
import re
import sys

warc=import_module("2120_kickstarter_warc_review_v3")
from concrete_deliverables import classify as classify_format
from format_boundaries import classify as classify_game_format

PROTECT=re.compile(
    r"\b(?:hex(?:[ -]?(?:crawl\w*|maps?|grids?|tiles?)|agon\w*|es)?|"
    r"role[ -]?play\w*|ttrpgs?|rpgs?|dnd|d\s*&\s*d|dungeon\w*|"
    r"regional maps?|world maps?|overland|wilderness travel|cartograph\w*|"
    r"battle[ -]?maps?|table[ -]?top|world[ -]?build\w*|campaign setting|"
    r"gamebooks?|game master|gamemaster|sourcebooks?|board[ -]?games?|miniatures?|dice games?|"
    r"settings? supplements?|encounter tables?|choose your own adventure|"
    r"jeu[x]? de r[oô]le|juegos? de rol|rollenspiel|gioc[oi] di ruolo|"
    r"comes with (?:a game|a deck)|print[ -](?:and[ -]|&[ -]?)play)\b",re.I)
GENERIC_MAP=re.compile(r"\b(?:maps?|mapping|mapmaker|cartograph\w*)\b",re.I)
PATTERNS = [
    (
        "specific physical object in introduction and reward",
        r"fidget (?:toys?|spinners?|devices?)|organizer designed for the imac|mac caddy|"
        r"super clamp|mini(?:ature)? clamp|clamp multi.tool|iron.on reflective strips?|"
        r"shaving brush|coffee extract tower|coffee drip tower|coffee dripper|"
        r"bike mount|sunglasses|solar lantern|headphone stand|stainless steel water bottle|"
        r"desk organizer|wallet|desk lamp|tea infuser|guitar pedal|lapel pins?",
        r"prototype|available in|stainless steel|aluminum|aluminium|matte (?:black|white)|"
        r"limited edition|plastic|bristle|blade|ceramic|adjustable|"
        r"handle|dimmable|reflective|shaving|steel|titanium|rubber|solder|light|batter\w*|fabric"
    ),
    (
        "specified reading work and paid print or digital copy",
        r"children.s (?:picture )?book|poetry (?:book|collection)|"
        r"fairy tales? (?:to|for)|picture book|novel|memoir|book (?:series|project)|"
        r"scholarly commentary|book into english|graphic novel|cookbook|comic book|"
        r"book of poems|book of photographs|"
        r"recueil de (?:contes|textes|po[eè]mes)|revues? sportives?|"
        r"journal litt[eé]raire|roman illustr[eé]|bande dessin[eé]e",
        r"paperback|hardcover|hardback|epub|mobi|printed cop\w*|"
        r"(?:digital|signed) (?:book|copy|edition|fairy tale)|"
        r"\d+ pages|collection de \d+|tirage|exemplaires?|(?:re|)prints?|"
        r"arrives? from the printers|first issue|couverture (?:rigide|souple)"
    ),
    (
        "physical show or exhibition with its facility or tickets",
        r"(?:photography|art|museum|gallery) exhibition|solo exhibition|"
        r"live theater|stage play|science exhibit|exhibit for (?:the |an? )?\w+ conference|"
        r"rented a booth at|photo exhibit|theatrical production|public mural",
        r"tickets?|gallery|venue|poster prints?|opening night|"
        r"\d+ prints?|stage|installed|public display|conference|artists|framed"
    )
]
PATTERNS=tuple((name,re.compile(r"\b(?:"+item+r")\b",re.I),re.compile(r"\b(?:"+fact+r")\b",re.I))
               for name,item,fact in PATTERNS)

def context(match):
    return match.string[max(0,match.start()-35):match.end()+45]

def classify(row):
    decision=warc.review(row)
    if decision.get("status") or row.get("reason"):
        if decision.get("status"):
            decision["rule"]=decision["rule_id"]
        return decision
    story=row["story"]
    offer=" ".join((row["title"],row["blurb"],story[:1600]))
    rewards=" ".join(row["rewards"])
    full=" ".join((offer,story,rewards))
    if PROTECT.search(full) or GENERIC_MAP.search(full):
        return decision
    for name,item,specification in PATTERNS:
        main=item.search(offer)
        detail=specification.search(rewards)
        if main and detail and detail.group().casefold() not in main.group().casefold():
            if name.startswith("specific physical") and not item.search(rewards) and not re.search(
                r"\b(?:get|receive|comes with|(?:one|1) x|available in)\b",rewards,re.I):
                continue
            decision.pop("reason",None)
            return dict(decision,status="excluded_explicit_non_target_offer",rule=name,
                        offer_evidence=context(main),reward_evidence=context(detail))
    source=dict(row,pitch=row["blurb"] or story[:480],category=row["source_category"] or "",
                profile_blurb=story,alternate_offer_texts=row["rewards"])
    for scorer in (classify_format,classify_game_format):
        candidate=scorer(source)
        if candidate and candidate["status"].startswith("excluded") and candidate.get("source_fact"):
            decision.pop("reason",None)
            return dict(decision,status=candidate["status"],rule=candidate["rule"],
                        offer_evidence=candidate["offered_object"],reward_evidence=candidate["source_fact"])
    return decision

def main():
    source,out=map(Path,sys.argv[1:3])
    counts=Counter()
    with source.open() as stream,(out/"kickstarter-original-story-decisions.ndjson").open("w") as accepted, (
        out/"kickstarter-original-story-holds.ndjson"
    ).open("w") as unresolved:
        for line in stream:
            if not line.endswith("\n"):
                break
            row=json.loads(line)
            revised=classify(row)
            counts[revised.get("rule") or revised.get("reason")]+=1
            print(json.dumps(revised,ensure_ascii=False),file=accepted if revised.get("status") else unresolved)
    (out/"story-audit.json").write_text(json.dumps(counts,ensure_ascii=False,indent=2)+"\n")

if __name__=="__main__":
    main()
