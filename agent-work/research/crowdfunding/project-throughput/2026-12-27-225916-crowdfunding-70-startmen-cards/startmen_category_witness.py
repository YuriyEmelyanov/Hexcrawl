"""Recover attributed titles from archived category tables as corroborating evidence."""
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

from lxml import html

from startmen_cards import text_string

def read_entries(reports,folder):
    historical=json.loads(reports.read_text())["catalogue"]["startman"]["category_snapshots"]
    by_id=defaultdict(list)
    by_locator=[]
    for page in historical:
        loc=folder/f"startmen-category-{page['date']}.html"
        if not loc.exists():
            continue
        data=loc.read_bytes()
        doc=html.fromstring(data,parser=html.HTMLParser(encoding="utf-8"))
        digest=sha256(data).hexdigest()
        if sha256(data).hexdigest()!=page["sha256"]:
            continue
        for anchor in doc.xpath("//a[@href]"):
            found=re.fullmatch(r"/project/(\d+)",anchor.get("href"))
            title=text_string(anchor)
            if not found or not title or len(title)<4:
                continue
            containers=anchor.xpath("ancestor::div[contains(concat(' ',normalize-space(@class),' '),' row ')][1]")
            sponsors=containers[0].xpath("./div[@title='Количество спонсоров']") if containers else []
            by_id[int(found[1])].append(dict(title=title,source_ref=page["url"],source_sha256=digest,
                                           category=page["category"],archive_capture=page["date"],
                                           sponsor_count_text=text_string(sponsors[0]) if sponsors else None))
        by_locator.append(dict(category=page["category"],capture=page["date"],source_ref=page["url"],
                               source_sha256=digest))
    return by_id,by_locator
def main():
    directory,prior=map(Path,sys.argv[1:3])
    by_id,index=read_entries(prior,directory)
    (directory/"category-index-audit.json").write_text(json.dumps({
        "verified_original_archived_category_sources":index,"distinct_tracker_ids_with_titles":len(by_id)
    },ensure_ascii=False,indent=2)+"\n")
    with (directory/"category-title-evidence.ndjson").open("w") as out:
        for i,rows in by_id.items():
            print(json.dumps({"tracker_id":i,"title_records":rows},ensure_ascii=False),file=out)
if __name__=="__main__":
    main()
