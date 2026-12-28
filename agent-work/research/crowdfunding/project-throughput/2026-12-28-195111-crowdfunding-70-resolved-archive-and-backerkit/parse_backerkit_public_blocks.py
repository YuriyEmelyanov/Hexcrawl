"""Extract only canonical BackerKit documents from saved batched public-source responses."""
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

BLOCKS = re.compile(r"\n-{25,}\n")
HEADLINE = re.compile(r"^.*\((https://www\.backerkit\.com/[^ )]+)\)\s*$")


def main(local):
    documents = {}
    seen = set()
    for path in sorted(local.glob("bk-web-*.json")):
        row = json.loads(path.read_text())
        data = row.get("source")
        if not data:
            continue
        signature = sha256(data.encode()).hexdigest()
        if signature in seen:
            continue
        seen.add(signature)
        for block in BLOCKS.split(data):
            block = block.strip()
            first = block.partition("\n")[0]
            m = HEADLINE.match(first)
            if not m or "Crawled:" not in block or "Total lines:" not in block:
                continue
            url = m.group(1).rstrip("/")
            if url not in documents or len(block) > len(documents[url]):
                documents[url] = block
    return documents


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    sources = Path(sys.argv[2])
    docs = main(folder)
    for i, row in enumerate(map(json.loads, sources.open())):
        url = row["canonical_url"]
        missing = []
        captures = []
        for field in ("pledge_levels", "add_ons_index"):
            locator = url + "/" + field
            text = docs.get(locator)
            if not text:
                missing.append(locator)
                continue
            top = [line.partition("### ")[-1] for line in text.splitlines()
                   if re.match(r"^L\d+: ### (?!Confirm|Share|Pledge Here|Search|Shipping)", line)]
            captures.append({"kind":field,"locator":locator, "found_lines":len(text.splitlines()),"headings":top})
        print(json.dumps({"position":i,"title":row["title"],"sources":captures,"missing":missing},ensure_ascii=False))
