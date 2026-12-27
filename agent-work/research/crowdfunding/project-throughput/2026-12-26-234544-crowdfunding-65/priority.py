"""Prioritize readable native campaign offers without assigning any verdict."""
import json
from pathlib import Path
import re
import sys
import unicodedata

def normalized(text):
    return "".join(c for c in unicodedata.normalize("NFKD",text.casefold()) if not unicodedata.combining(c))

topics=re.compile(
    r"\b(?:film|cinema|documentaire|concert|album|orchestre|theatre|spectacle|danse|"
    r"piano|guitare|ballet|exposition|photograph\w*|roman|livre|magazine|editions?|"
    r"cafe|restaurant|chocolat|boutique|epicerie|savon\w*|patisserie|brasserie|"
    r"fromag\w*|boulangerie|vin|biere|cuisine|chaussur\w*|robe|vetement\w*|bijou\w*|"
    r"festival|ecole|scolair\w*|hopital|sante|voyage|poulailler|orphelinat|"
    r"rugby|football|sport\w*|handball|volley|competition|atelier|librairie|"
    r"handmade|school|scuola|boek|corto|athlet\w*)\b"
)
source=Path(sys.argv[1])
rows=list(map(json.loads,source.read_text().splitlines()))
def priority(row):
    t,p=(normalized(row[k]) for k in ("title","pitch"))
    return -(int(bool(topics.search(t)))+int(bool(topics.search(p))))
rows.sort(key=priority)
for row in rows[:int(sys.argv[2])]:
    print(json.dumps(row,ensure_ascii=False))
