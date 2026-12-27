"""Prioritize an archive-link tranche by evidence specificity."""
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

from adjudicate_author_links import tokens

PRODUCT = re.compile(r"/(?:products?|product-detail|product_detail|listing|object|shop|l|book|books|campaign|campaigns|app|dp|gp/product)/[^/?]+", re.I)
TARGET = re.compile(r"\b(?:hexcrawl|hex crawl|hex map|hexagonal|regional map|overland|worldbuilding|sandbox|tabletop role.playing|shadowdark|mausritter)\b", re.I)

def prioritize(row):
    url = urlsplit(row["publisher_link"])
    words = set(tokens(row["title"]))
    slug = set(tokens(unquote(url.path).replace("-", " ").replace("_", " ")))
    domain = url.hostname or ""
    exact_slug = len(words & slug) >= 2
    exact_path = PRODUCT.search(url.path) or re.search(r"\.itch\.io$", domain)
    target = bool(TARGET.search(row["title"]))
    guide = bool(re.search(r"kickstarter|preorder", url.path, re.I))
    return (5 * bool(exact_path) + 4 * bool(exact_slug) + 3 * target + 2 * guide, row["launch_utc"], row["native_id"])

root = Path(sys.argv[1])
rows = list(map(json.loads, gzip.open(root / "indexed-archive-creator-links.ndjson.gz", "rt")))
prior = set()
if len(sys.argv)>3:
    prior = {r["native_id"] for r in map(json.loads,gzip.open(sys.argv[3],"rt"))}
rows = [r for r in rows if r["native_id"] not in prior]
total = Counter(r["publisher_link"] for r in rows)
ordered = sorted((r for r in rows if total[r["publisher_link"]] == 1), key=prioritize, reverse=True)
archived = ordered[:int(sys.argv[2])]
with gzip.open(root / "priority-tranche.ndjson.gz", "wt") as out:
    for row in archived:
        print(json.dumps(row, ensure_ascii=False), file=out)
print(json.dumps({"unique_links":len(ordered),"requested":len(archived),"excluded_previously_requested":len(prior),"priority_levels":Counter(prioritize(r)[0] for r in ordered)}))
