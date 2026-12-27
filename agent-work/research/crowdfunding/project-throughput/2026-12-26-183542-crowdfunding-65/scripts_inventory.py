"""Measure untranslated canonical rows by Unicode script in the April original."""
import csv
from collections import Counter
import gzip
import io
import json
from pathlib import Path
import re
import sys
import zipfile


def main():
    archive, root, guard = map(Path, sys.argv[1:4])
    reviewed=set()
    for line in guard.open():
        platform, native = line.rstrip().split("\t")
        if platform=="Kickstarter":
            reviewed.add(int(native))
    script={"japanese_kana":re.compile("[\u3040-\u30ff]"),
            "cjk_ideograph":re.compile("[\u3400-\u9fff]"),
            "korean_hangul":re.compile("[\uac00-\ud7af]"),
            "cyrillic":re.compile("[\u0400-\u04ff]"),
            "arabic":re.compile("[\u0600-\u06ff]")}
    sizes=Counter()
    options=set()
    for file in sorted(root.glob("ks-apr2026-*.tsv.gz")):
        for line in gzip.open(file,"rt"):
            fields=line.split("\t")
            if fields[1].startswith("U"):
                options.add(int(fields[0]))
    with zipfile.ZipFile(archive) as source, source.open(source.namelist()[0]) as raw:
        for number,r in enumerate(csv.DictReader(io.TextIOWrapper(raw,encoding="utf-8-sig")),2):
            native=r["id"]
            if not native.isdigit():
                continue
            native=int(native)
            if native in reviewed or native not in options:
                continue
            content=r["name"]+" "+r["blurb"]
            hit=next((k for k,p in script.items() if len(p.findall(content))>=7),None)
            if hit is None:
                continue
            sizes[(hit,r["category_parent_name"])]+=1
            print(json.dumps({"script":hit,"row":number,**r},ensure_ascii=False))
    print(dict(sizes),file=sys.stderr)


if __name__=="__main__":
    main()
