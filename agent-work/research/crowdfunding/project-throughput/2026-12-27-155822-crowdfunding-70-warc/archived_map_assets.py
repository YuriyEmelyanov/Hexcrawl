"""Locate advertised map images in a verified original Kickstarter campaign archive."""
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
from hashlib import sha256
from pathlib import Path
import re
import sys
from urllib.request import Request,urlopen
from lxml import html

folder,path=map(Path,sys.argv[1:3])
wanted=set(map(int,sys.argv[3:]))
rows=[row for row in map(json.loads,path.open()) if row["native_id"] in wanted and not row.get("reason")]
def inspect(row):
    native=row["native_id"]
    locator=row["source_locator"]
    start,n=locator["offset"],locator["length"]
    last=start+n-1
    request=Request(row["source_url"],headers={"Range":f"bytes={start}-{last}",
                    "Accept-Encoding":"identity"})
    try:
        with urlopen(request,timeout=12) as res:
            raw=res.read(n+1)
            assert res.status==206 and len(raw)==n and res.headers["Content-Range"].startswith(f"bytes {start}-{last}/")
        payload=gzip.decompress(raw)
        headers,_,remainder=payload.partition(b"\r\n\r\n")
        body=remainder.partition(b"\r\n\r\n")[2]
        assert locator["warc_record_id"].encode() in headers
        page=html.fromstring(body)
        evidence=[]
        for img in page.xpath('//*[@id="story" or @id="project-description"]//img|//*[contains(@class,"full-description")]//img'):
            parent=img.getparent()
            link=img.get("data-src") or img.get("src")
            description=" ".join(parent.text_content().split())[:160]
            alt=img.get("alt") or ""
            nearby=" ".join(" ".join(n.text_content().split())[:90]
                for n in (parent.getprevious(),parent.getnext()) if n is not None)
            if link:
                evidence.append({"asset_url":link,"alt":alt,"caption":description,"nearby":nearby})
        if not evidence:
            for img in page.xpath("//figure//img"):
                link=img.get("data-src") or img.get("src")
                if link:
                    evidence.append({"asset_url":link,"alt":img.get("alt") or ""})
        result={**row["source_locator"],"campaign_url":row["canonical_url"],
                "payload_sha256":sha256(payload).hexdigest(),"images":evidence}
    except (OSError,ValueError,TypeError,AssertionError) as err:
        result={"campaign_url":row["canonical_url"],"error":str(err),"error_type":type(err).__name__}
    (folder/f"maps-{native}.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
with ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(inspect,rows))
