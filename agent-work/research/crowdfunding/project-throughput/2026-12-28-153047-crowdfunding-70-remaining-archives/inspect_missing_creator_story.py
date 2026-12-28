"""Look for validated creator text in public response structures that kept pledge tiers."""
import gzip
from collections import Counter
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from lxml import html
from commoncrawl_index_ranges import read_range
from recover_bulk_captures import original_project

folder = Path("batch70/next89")
records = [row for row in map(json.loads, (folder / "original-warcs-00000-03514.ndjson").open())
           if not row.get("error") and not row["story"] and len(row["rewards"]) > 4
           and row["collection"] == "CC-MAIN-2020-05"]
for index in (0, len(records)//2, len(records)-1):
    row=records[index]
    data,_=read_range(row["source_url"], int(row["offset"]),int(row["offset"])+int(row["length"])-1)
    raw=gzip.decompress(data).split(b"\r\n\r\n",2)[-1]
    if raw.startswith(b"\x1f\x8b"):
        raw=gzip.decompress(raw)
    page=html.fromstring(raw,parser=html.HTMLParser(encoding="utf-8"))
    project,_=original_project(raw,page)
    script_info=[(node.get("type"),node.get("id"),len(node.text or "")) for node in page.xpath("//script") if len(node.text or "")>100]
    attr=[(node.tag,node.get("id",""),node.get("class",""),len(" ".join(node.text_content().split()))) for node in page.xpath("//*[@class or @id]") if re.search(r'description|story|description|creator',node.get("class","")+" "+node.get("id",""),re.I)]
    print({"native":row["native_id"],"title":row["title"],"suffix":row["suffix"],"html":len(raw),"meta_fields":sorted(project),
           "scripts":script_info,"markup_nodes":attr[:40]},flush=True)
