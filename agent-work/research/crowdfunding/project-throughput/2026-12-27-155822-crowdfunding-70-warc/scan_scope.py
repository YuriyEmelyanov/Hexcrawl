"""Find possible regional campaign material in the original campaign story and reward."""
import json
from pathlib import Path
import re
import sys

HEX=re.compile(
    r"\b(?:hex[ -]?(?:crawl\w*|maps?|grids?|tiles?)|"
    r"hexagons? (?:crawl|grid|map|terrain|travel|overland)|"
    r"hexagonal (?:tiles?|grid|map)|"
    r"numbered hex(?:es)?|\d+[- ]mile hex(?:es)?|"
    r"hex(es)? (?:on (?:the |your )?map|across|with points of interest))\b",re.I)
REGIONAL=re.compile(
    r"\b(?:overland(?: travel| maps?| exploration)?|regional maps?|"
    r"wilderness (?:crawl|map|travel|exploration|sandbox)|"
    r"map of (?:the |a )?(?:region|world|province|wilderness|kingdom)|"
    r"wilderness travel procedure|point[ -]?crawl\w*|"
    r"hexcrawl\w*|atlas)\b",re.I)
TABLETOP=re.compile(
    r"\b(?:rpgs?|table ?top|role[ -]?play\w*|dungeons? and dragons|d\s*&\s*d|ad&d|"
    r"dnd|dungeon master|game master|gm|osric|old[ -]?school essentials|"
    r"shadowdark|dungeon crawl classics|fantasy adventure module|"
    r"mazes?\s*(?:&|and)\s*minotaurs?|setting guide|m[oö]rk borg)\b",re.I)

def scan(source):
    for line in source:
        if not line.endswith("\n"):
            break
        row=json.loads(line)
        if row.get("reason"):
            continue
        description=" ".join((row["title"],row["blurb"],row["story"],*row["rewards"]))
        signals=list(HEX.finditer(description))
        broad=list(REGIONAL.finditer(description))
        if not signals and not (broad and TABLETOP.search(description)):
            continue
        unique={}
        for match in signals+broad:
            snippet=description[max(0,match.start()-78):match.end()+110]
            unique.setdefault(match.group().casefold(),snippet)
        snapshot={k:row[k] for k in ("native_id","title","canonical_url","launch_utc","source_url",
                                    "source_locator","outcome_as_reported")}
        geometry = any(re.sub(r"[ -]", "", m.group().casefold()).startswith("hexcrawl") is False
                       for m in signals)
        yield dict(snapshot,explicit_hex_geometry=geometry,
                   explicit_hexcrawl_use=any("crawl" in m.group().casefold() for m in signals),
                   scope_evidence=unique)

def main():
    source,destination=map(Path,sys.argv[1:3])
    with source.open() as stream:
        matches=list(scan(stream))
    destination.write_text(json.dumps(matches,ensure_ascii=False,indent=2)+"\n")

if __name__=="__main__":
    main()
