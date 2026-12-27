"""Recognize positively specified physical figurines and desk/dice accessories across categories."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import json
import re

from deliverable_pairs import exclude_inflight, regional
from pending import pending_ids, source_rows
from review import KS, tidy

root = Path(__file__).parent
material = re.compile(r"(?i)\b(?:resin|metal|pewter|plastic|bronze|brass|porcelain|ceramic|acrylic|filament|"
                      r"plywood|oak|walnut|cherry\s+wood|leather|nylon|cotton|velvet|wooden|silicone)\b")
sculpt = re.compile(r"(?i)\b(?:figure|figures|figurine\w*|miniature\w*|busts?|statues?|diorama\w*)\b")
fabrication = re.compile(r"(?i)\b(?:pre[- ]?support\w*|stl\s+files?|3d\s+print\w*|unpainted|paintable|"
                         r"hollowed\s+and\s+supported|cast\s+in|hand[ -]cast|high[ -]detail|sculpted\s+by|"
                         r"(?:28|30|32|35|54|75|90|120)\s*mm|1\s*:\s*(?:6|8|9|10|12|14|16|20|24|28|32|35|48|56|72))\b")
shape = re.compile(
    r"(?i)\b(?:(?:(?:collectible|collectable|display|paintable|unpainted|character|portrait)\s+(?:scale\s+)?(?:busts?|figurines?|statues?))|"
    r"(?:miniatures?|busts?|statues?)\s+for\s+(?:painting|painters|collectors|display)|"
    r"(?:3d\s+print\w*|resin|bronze|metal|pewter|hand[ -]cast)\s+(?:display\s+|character\s+)?(?:busts?|figurines?|statues?)|"
    r"(?:32|54|75|90|120)\s*mm\s+(?:collectible\s+|display\s+|resin\s+)?(?:busts?|figurines?|statues?))\b")
dice_set = re.compile(r"(?i)\b(?:(?:roll[ -]top|foldable|folding|leather|fabric|drawstring|velvet|wooden|acrylic)\s+dice\s+(?:bags?|trays?|towers?|vaults?)|"
                      r"(?:hand[ -]poured|precision[ -]machined|hand[ -]cast|engraved|machined|sharp[ -]edged|"
                      r"polyhedral|seven[ -]piece|7[ -]piece|metal|resin)\s+(?:polyhedral\s+|resin\s+|metal\s+)?dice\s+(?:sets?|collection)|"
                      r"(?:7|seven)\s+(?:polyhedral\s+)?(?:metal|resin|acrylic|gemstone)\s+dice)\b")
more_than = re.compile(r"(?i)\b(?:scenario\w*|adventure\w*|rule[s]?\s*(?:set|book|for|module|system)|rulebook|"
                       r"role[ -]?play\s*(?:system|guide|manual)|map\w*|dungeons?|campaign\s+(?:play|rules)|"
                       r"gameplay\s+mechanic|sandbox|cartograph\w*|table[ -]top\s+(?:strategy|board)\s+game|"
                       r"expansion\s+for|battle\s+simulator|terrain|settlement|companion\s+(?:book|module)|"
                       r"solo\s+(?:game|rpg)|board\s+game\s+rules|starter\s+box|digital\s+tool|"
                       r"downloadable\s+map|dice\s+game|card\s+game|comic\s+book|zine|board\s+game)\b")
def screen(c,t,b,u):
    t,b=tidy(t),tidy(b)
    if not KS.match(u) or len(t)<3 or len(b)<30:return
    all_text=t+' '+b
    scrub=re.sub(r'(?i)\b(?:for|compatible\s+with)\s+(?:dungeons?\s*(?:and|&)\s*dragons|d\s*&\s*d|pathfinder|'
                 r'table[ -]?top\s+(?:rpgs?|games?)|tt?rpgs?)\b','',all_text)
    if regional.search(scrub) or more_than.search(scrub):return
    if (s:=shape.search(b)) and sculpt.search(t) and (form:=fabrication.search(b)):
        return 'figurine-or-display-sculpture', [s.group(),form.group()]
    if 'dice' in t.casefold() and (s:=dice_set.search(b)) and (m:=material.search(all_text)):
        return 'physical-dice-or-holder', [s.group(),m.group()]

def main():
    pending=pending_ids()
    exclude_inflight(pending)
    for name in ('deliverable-pairs-matches.json',):
        for r in json.loads((root/name).read_text()):
            pending.pop(r[1],None)
    samples, stats, rows = defaultdict(list), defaultdict(Counter), []
    for ident,year,source,c,t,b,u in source_rows(pending):
        stats[year]['dated_rows_examined']+=1
        if d:=screen(c,t,b,u):
            rule,loc=d
            stats[year][rule]+=1
            rows.append([year,ident,rule,source,loc])
            samples[rule].append([sha256(str(ident).encode()).hexdigest()[:10],ident,t,b,c,loc])
    rows.sort()
    (root/'physical-game-accessories-matches.json').write_text(json.dumps(rows,ensure_ascii=False))
    (root/'physical-game-accessories-summary.json').write_text(json.dumps({'scanned_by_year':stats},ensure_ascii=False))
    (root/'physical-game-accessories-audit.json').write_text(json.dumps(
        {rule:sorted(rows)[:50] for rule,rows in samples.items()},ensure_ascii=False))
    print(len(rows),Counter(r[2] for r in rows))
if __name__=='__main__':main()
